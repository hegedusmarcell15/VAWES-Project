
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
    EmailService emailService,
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

        if (await context.Users.AnyAsync(user => user.Username == username, cancellationToken))
            return Conflict(new ProblemDetails { Title = "That username is already registered." });

        if (await context.Users.AnyAsync(user => user.Email == email, cancellationToken))
            return Conflict(new ProblemDetails { Title = "That email address is already registered." });

        var user = new User
        {
            Username = username,
            Email = email,
            CreatedAt = DateTime.UtcNow,
            IsAdmin = false,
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

        return StatusCode(StatusCodes.Status201Created, new
        {
            message = "Registration complete. You can now sign in.",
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

        user.LastLoginAt = DateTime.UtcNow;
        await context.SaveChangesAsync(cancellationToken);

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
                IsPersistent = request.RememberMe,
                ExpiresUtc = DateTimeOffset.UtcNow.Add(
                    request.RememberMe
                        ? TimeSpan.FromDays(30)
                        : TimeSpan.FromHours(12)),
                AllowRefresh = true,
            });

        return Ok(new { user = PublicUser(user) });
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
}

public sealed class LoginRequest
{
    [Required, StringLength(255)]
    public string Identifier { get; set; } = string.Empty;

    [Required, StringLength(128)]
    public string Password { get; set; } = string.Empty;

    public bool RememberMe { get; set; }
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
