
using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Vawes.Models;
using Vawes.Security;
using Vawes.Services;

namespace Vawes.Controllers;

[ApiController]
[Route("api/auth")]
public sealed partial class AuthController(
    VaweContext context,
    IPasswordHasher<User> passwordHasher,
    AdminEmailAllowlist adminEmailAllowlist,
    IConfiguration configuration,
    IEmailSender emailService,
    ITurnstileVerifier turnstile,
    EmailBudget emailBudget,
    ILogger<AuthController> logger) : ControllerBase
{
    private static readonly string DummyPasswordHash = CreateDummyPasswordHash();

    [HttpPost("register")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> Register(
        [FromBody] RegisterRequest request,
        CancellationToken cancellationToken)
    {
        var username = request.Username.Trim();
        var email = request.Email.Trim().ToLowerInvariant();

        // Bot traps first, before anything costs a call to Cloudflare: a hidden field people never see,
        // and a form filled in faster than a person can type.
        var minFormMs = configuration.GetValue<int?>("Signup:MinFormMilliseconds") ?? 2000;
        if (!string.IsNullOrEmpty(request.Website) || (request.FormMs ?? 0) < minFormMs)
            return BadRequest(new ProblemDetails { Title = "Signup failed. Please try again." });

        if (!await turnstile.VerifyAsync(request.TurnstileToken, ClientAddress.For(HttpContext), cancellationToken))
            return BadRequest(new ProblemDetails
            {
                Title = "We couldn't confirm you're a person. Please complete the check and try again.",
            });

        if (!UsernamePattern().IsMatch(username))
            return BadRequest(new ProblemDetails
            {
                Title = "Username must be 3-50 characters and use only letters, numbers, dots, underscores, or hyphens.",
            });

        if (!PasswordIsStrong(request.Password))
            return BadRequest(new ProblemDetails
            {
                Title = "Password must be at least 10 characters and include an uppercase letter, a lowercase letter, and a number.",
            });

        if (DisposableEmailDomains.IsDisposable(email))
            return BadRequest(new ProblemDetails { Title = "Please use a permanent email address, not a throwaway one." });

        if (await context.Users.AnyAsync(user => user.Username == username, cancellationToken))
            return Conflict(new ProblemDetails { Title = "That username is already registered." });

        if (await context.Users.AnyAsync(user => user.Email == email, cancellationToken))
            return Conflict(new ProblemDetails { Title = "That email address is already registered." });

        // Without a code email nobody can finish signing up, so pause signups once today's emails are spent.
        if (RequireConfirmation && !emailBudget.HasRoom)
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new ProblemDetails
            {
                Title = "Signups are paused for today. Please try again tomorrow.",
            });

        var user = new User
        {
            Username = username,
            Email = email,
            CreatedAt = DateTime.UtcNow,
            IsAdmin = false,
            EmailConfirmed = !RequireConfirmation,
        };

        user.PasswordHash = passwordHasher.HashPassword(user, request.Password);
        context.Users.Add(user);

        try
        {
            await context.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            var duplicate = await context.Users.AsNoTracking().AnyAsync(
                existing => existing.Username == username || existing.Email == email,
                cancellationToken);

            if (!duplicate) throw;

            return Conflict(new ProblemDetails
            {
                Title = "That username or email address is already registered."
            });
        }

        if (!RequireConfirmation)
            return StatusCode(StatusCodes.Status201Created, new
            {
                message = "Registration complete. You can now sign in.",
                needsConfirmation = false,
                user = PublicUser(user),
            });

        await SendCodeAsync(user, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, new
        {
            message = "We sent a 6-digit code to your email address. Type it in to finish signing up.",
            needsConfirmation = true,
            email = user.Email,
            user = PublicUser(user),
        });
    }

    [HttpPost("login")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> Login(
        [FromBody] LoginRequest request,
        CancellationToken cancellationToken)
    {
        var identifier = request.Identifier.Trim();
        var normalizedIdentifier = identifier.ToLowerInvariant();

        var user = await context.Users.FirstOrDefaultAsync(
            candidate => candidate.Email == normalizedIdentifier || candidate.Username == identifier,
            cancellationToken);

        var hashToVerify = user?.PasswordHash ?? DummyPasswordHash;

        var verification = passwordHasher.VerifyHashedPassword(
            user ?? new User(),
            hashToVerify,
            request.Password);

        if (user is null || verification == PasswordVerificationResult.Failed)
            return Unauthorized(new ProblemDetails
            {
                Title = "The username/email or password is incorrect."
            });

        if (verification == PasswordVerificationResult.SuccessRehashNeeded)
            user.PasswordHash = passwordHasher.HashPassword(user, request.Password);

        // The right password on an unconfirmed account: send a fresh code (once a minute) and ask for it.
        if (RequireConfirmation && !user.EmailConfirmed)
        {
            if (ConfirmationCodes.CanResend(user, DateTime.UtcNow))
                await SendCodeAsync(user, cancellationToken);
            else
                await context.SaveChangesAsync(cancellationToken);

            var problem = new ProblemDetails
            {
                Status = StatusCodes.Status403Forbidden,
                Title = "Confirm your email address first. We sent you a 6-digit code.",
            };
            problem.Extensions["code"] = "email_unconfirmed";
            problem.Extensions["email"] = user.Email;
            return StatusCode(StatusCodes.Status403Forbidden, problem);
        }

        user.LastLoginAt = DateTime.UtcNow;
        await context.SaveChangesAsync(cancellationToken);
        await SignInUserAsync(user, request.RememberMe);
        return Ok(new { user = PublicUser(user) });
    }

    [HttpPost("confirm-email")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> ConfirmEmail(
        [FromBody] ConfirmEmailRequest request,
        CancellationToken cancellationToken)
    {
        const string wrongCode = "That code isn't right. Check the email and try again.";
        var email = request.Email.Trim().ToLowerInvariant();
        var user = await context.Users.FirstOrDefaultAsync(candidate => candidate.Email == email, cancellationToken);

        // Unknown and already-confirmed addresses get the same answer as a wrong code.
        if (user is null || user.EmailConfirmed)
            return BadRequest(new ProblemDetails { Title = wrongCode });

        var result = ConfirmationCodes.Check(user, request.Code, DateTime.UtcNow);
        if (result != ConfirmResult.Ok)
        {
            await context.SaveChangesAsync(cancellationToken);
            return BadRequest(new ProblemDetails
            {
                Title = result switch
                {
                    ConfirmResult.Expired => "This code has expired. Ask for a new one.",
                    ConfirmResult.TooManyTries => "Too many wrong tries. Ask for a new code.",
                    _ => wrongCode,
                },
            });
        }

        ConfirmationCodes.Confirm(user);
        user.LastLoginAt = DateTime.UtcNow;
        await context.SaveChangesAsync(cancellationToken);
        await SignInUserAsync(user, request.RememberMe);
        return Ok(new { user = PublicUser(user) });
    }

    [HttpPost("resend-code")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> ResendCode(
        [FromBody] ResendCodeRequest request,
        CancellationToken cancellationToken)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        var user = await context.Users.FirstOrDefaultAsync(candidate => candidate.Email == email, cancellationToken);

        if (user is { EmailConfirmed: false } && ConfirmationCodes.CanResend(user, DateTime.UtcNow))
            await SendCodeAsync(user, cancellationToken);

        // Same answer whether or not the address exists or the cooldown held the email back.
        return Ok(new { message = "If that account is waiting for confirmation, a new code is on its way." });
    }

    private bool RequireConfirmation =>
        configuration.GetValue<bool?>("Auth:RequireEmailConfirmation") ?? true;

    [HttpGet("signup-config")]
    public IActionResult SignupConfig() =>
        Ok(new { turnstileSiteKey = configuration["Turnstile:SiteKey"] ?? string.Empty });

    /// <summary>Gives the user a fresh code, saves it, and emails it. A failed email is logged, never fatal.</summary>
    private async Task SendCodeAsync(User user, CancellationToken cancellationToken)
    {
        if (!emailBudget.TryTake())
        {
            logger.LogWarning("Daily confirmation email budget is spent; no code sent to user {UserId}.", user.Id);
            return;
        }

        var code = ConfirmationCodes.Issue(user, DateTime.UtcNow);
        await context.SaveChangesAsync(cancellationToken);
        try
        {
            await emailService.SendConfirmationCodeAsync(user.Email, code, cancellationToken);
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            logger.LogError(exception, "Confirmation code email delivery failed.");
        }
    }

    private async Task SignInUserAsync(User user, bool rememberMe)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(ClaimTypes.Name, user.Username),
        };

        if (adminEmailAllowlist.IsAllowed(user))
            claims.Add(new Claim(ClaimTypes.Role, "Admin"));

        await HttpContext.SignInAsync(
            CookieAuthenticationDefaults.AuthenticationScheme,
            new ClaimsPrincipal(new ClaimsIdentity(
                claims,
                CookieAuthenticationDefaults.AuthenticationScheme)),
            new AuthenticationProperties
            {
                IsPersistent = rememberMe,
                ExpiresUtc = DateTimeOffset.UtcNow.Add(
                    rememberMe
                        ? TimeSpan.FromDays(30)
                        : TimeSpan.FromHours(12)),
                AllowRefresh = true,
            });
    }

    [HttpPost("forgot-password")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> ForgotPassword(
        [FromBody] ForgotPasswordRequest request,
        CancellationToken cancellationToken)
    {
        const string responseMessage =
            "If an account with that email exists, a password reset link will be sent.";

        var email = request.Email.Trim().ToLowerInvariant();

        var user = await context.Users.FirstOrDefaultAsync(
            candidate => candidate.Email == email,
            cancellationToken);

        if (user is null)
            return Ok(new { message = responseMessage });

        var resetUrl = configuration["Frontend:PasswordResetUrl"];

        if (string.IsNullOrWhiteSpace(resetUrl))
            throw new InvalidOperationException("Password reset URL is not configured.");

        var existingTokens = await context.PasswordResetTokens
            .Where(token => token.UserId == user.Id)
            .ToListAsync(cancellationToken);

        context.PasswordResetTokens.RemoveRange(existingTokens);

        var rawToken = Convert.ToHexString(
            RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();

        var tokenHash = Convert.ToHexString(
            SHA256.HashData(Encoding.UTF8.GetBytes(rawToken))).ToLowerInvariant();

        var resetToken = new PasswordResetToken
        {
            UserId = user.Id,
            TokenHash = tokenHash,
            CreatedAt = DateTime.UtcNow,
            ExpiresAt = DateTime.UtcNow.AddMinutes(30),
        };

        context.PasswordResetTokens.Add(resetToken);
        await context.SaveChangesAsync(cancellationToken);

        var resetLink = $"{resetUrl}?token={Uri.EscapeDataString(rawToken)}";

        try
        {
            await emailService.SendPasswordResetEmailAsync(
                user.Email,
                resetLink,
                cancellationToken);
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            context.PasswordResetTokens.Remove(resetToken);
            await context.SaveChangesAsync(CancellationToken.None);

            logger.LogError(exception, "Password reset email delivery failed.");
        }

        return Ok(new { message = responseMessage });
    }

    [HttpPost("reset-password")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> ResetPassword(
        [FromBody] ResetPasswordRequest request,
        CancellationToken cancellationToken)
    {
        if (!PasswordIsStrong(request.NewPassword))
            return BadRequest(new ProblemDetails
            {
                Title = "Password must be at least 10 characters and include an uppercase letter, a lowercase letter, and a number.",
            });

        await using var transaction =
            await context.Database.BeginTransactionAsync(cancellationToken);

        var tokenHash = Convert.ToHexString(
            SHA256.HashData(Encoding.UTF8.GetBytes(request.Token))).ToLowerInvariant();

        var resetToken = await context.PasswordResetTokens
            .Include(token => token.User)
            .FirstOrDefaultAsync(
                token => token.TokenHash == tokenHash &&
                        token.ExpiresAt > DateTime.UtcNow,
                cancellationToken);

        if (resetToken is null)
            return BadRequest(new ProblemDetails
            {
                Title = "This password reset link is invalid or has expired."
            });

        var user = resetToken.User;

        user.PasswordHash = passwordHasher.HashPassword(
            user,
            request.NewPassword);

        var userTokens = await context.PasswordResetTokens
            .Where(token => token.UserId == user.Id)
            .ToListAsync(cancellationToken);

        context.PasswordResetTokens.RemoveRange(userTokens);

        await context.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return Ok(new
        {
            message = "Your password has been reset successfully. You can now sign in."
        });
    }

    [HttpPost("logout")]
    [Authorize]
    public async Task<IActionResult> Logout()
    {
        var origins = Request.Headers.Origin;

        var trustedRequest = origins.Count > 0
            ? origins.Count == 1 &&
              FrontendOriginValidator.IsTrustedOrigin(origins[0], configuration)
            : Request.Headers.Referer.Count == 1 &&
              FrontendOriginValidator.IsTrustedReferer(
                  Request.Headers.Referer[0],
                  configuration);

        if (!trustedRequest)
            return Problem(
                title: "Logout requests must come from a trusted frontend origin.",
                statusCode: StatusCodes.Status403Forbidden);

        await HttpContext.SignOutAsync(
            CookieAuthenticationDefaults.AuthenticationScheme);

        return NoContent();
    }

    [HttpGet("me")]
    [Authorize]
    public async Task<IActionResult> Me(CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);

        if (!int.TryParse(userId, out var id))
            return Unauthorized();

        var user = await context.Users.AsNoTracking().SingleOrDefaultAsync(
            candidate => candidate.Id == id,
            cancellationToken);

        if (user is null)
        {
            await HttpContext.SignOutAsync(
                CookieAuthenticationDefaults.AuthenticationScheme);

            return Unauthorized();
        }

        return Ok(new { user = PublicUser(user) });
    }

    /// <summary>Marks a "What's new" version as seen so the popup doesn't show again on any device.</summary>
    [HttpPost("seen-version")]
    [Authorize]
    public async Task<IActionResult> SeenVersion([FromBody] SeenVersionRequest request, CancellationToken cancellationToken)
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id))
            return Unauthorized();
        if (request.Version is null || !VersionPattern().IsMatch(request.Version))
            return Problem(title: "Version must look like 1.2.3.", statusCode: StatusCodes.Status400BadRequest);

        var user = await context.Users.SingleOrDefaultAsync(candidate => candidate.Id == id, cancellationToken);
        if (user is null) return Unauthorized();

        user.LastSeenVersion = request.Version;
        await context.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    private object PublicUser(User user) => new
    {
        user.Id,
        user.Username,
        user.Email,
        avatarUrl = user.AvatarUrl,
        isAdmin = adminEmailAllowlist.IsAllowed(user),
        lastSeenVersion = user.LastSeenVersion,
        shareListening = user.ShareListening,
    };

    [GeneratedRegex(@"^\d{1,4}\.\d{1,4}\.\d{1,4}$", RegexOptions.CultureInvariant)]
    private static partial Regex VersionPattern();

    private static bool PasswordIsStrong(string password) =>
        password.Length >= 10 &&
        password.Any(char.IsUpper) &&
        password.Any(char.IsLower) &&
        password.Any(char.IsDigit);

    private static string CreateDummyPasswordHash()
    {
        var hasher = new PasswordHasher<User>();

        return hasher.HashPassword(
            new User(),
            Convert.ToHexString(Guid.NewGuid().ToByteArray()));
    }

    [GeneratedRegex(@"^[\p{L}\p{N}._-]{3,50}$", RegexOptions.CultureInvariant)]
    private static partial Regex UsernamePattern();
}

public sealed class SeenVersionRequest
{
    public string? Version { get; set; }
}

public sealed class RegisterRequest
{
    [Required, StringLength(50, MinimumLength = 3)]
    public string Username { get; set; } = string.Empty;

    [Required, EmailAddress, StringLength(255)]
    public string Email { get; set; } = string.Empty;

    [Required, StringLength(128, MinimumLength = 10)]
    public string Password { get; set; } = string.Empty;

    /// <summary>The Cloudflare Turnstile token from the signup form.</summary>
    [StringLength(2048)]
    public string? TurnstileToken { get; set; }

    /// <summary>Hidden trap field: people never see it, bots fill it in.</summary>
    [StringLength(200)]
    public string? Website { get; set; }

    /// <summary>How long the form was open before it was sent, in milliseconds.</summary>
    public int? FormMs { get; set; }
}

public sealed class LoginRequest
{
    [Required, StringLength(255)]
    public string Identifier { get; set; } = string.Empty;

    [Required, StringLength(128)]
    public string Password { get; set; } = string.Empty;

    public bool RememberMe { get; set; }
}

public sealed class ConfirmEmailRequest
{
    [Required, EmailAddress, StringLength(255)]
    public string Email { get; set; } = string.Empty;

    [Required, StringLength(20)]
    public string Code { get; set; } = string.Empty;

    public bool RememberMe { get; set; }
}

public sealed class ResendCodeRequest
{
    [Required, EmailAddress, StringLength(255)]
    public string Email { get; set; } = string.Empty;
}

public sealed class ForgotPasswordRequest
{
    [Required, EmailAddress, StringLength(255)]
    public string Email { get; set; } = string.Empty;
}

public sealed class ResetPasswordRequest
{
    [Required, StringLength(64, MinimumLength = 64)]
    public string Token { get; set; } = string.Empty;

    [Required, StringLength(128, MinimumLength = 10)]
    public string NewPassword { get; set; } = string.Empty;
}
