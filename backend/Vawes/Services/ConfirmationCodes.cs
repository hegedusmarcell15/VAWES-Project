using System.Security.Cryptography;
using System.Text;
using Vawes.Models;

namespace Vawes.Services;

public enum ConfirmResult { Ok, Wrong, Expired, TooManyTries }

/// <summary>
/// The 6-digit email confirmation code: valid 15 minutes, stored only as a hash, dead after 5 wrong
/// tries, resendable once a minute, at most 5 per account. Accounts still unconfirmed after 24 hours are swept away.
/// </summary>
public static class ConfirmationCodes
{
    public static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(15);
    public static readonly TimeSpan ResendCooldown = TimeSpan.FromSeconds(60);
    public static readonly TimeSpan UnconfirmedLifetime = TimeSpan.FromHours(24);
    public const int MaxAttempts = 5;
    public const int MaxCodes = 5;

    /// <summary>Gives the user a fresh code (replacing any old one) and returns it for the email.</summary>
    public static string Issue(User user, DateTime now)
    {
        var code = RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6");
        user.ConfirmCodeHash = Hash(user.Id, code);
        user.ConfirmCodeExpiresAt = now + Lifetime;
        user.ConfirmCodeSentAt = now;
        user.ConfirmAttempts = 0;
        user.ConfirmCodesSent++;
        return code;
    }

    /// <summary>Checks a typed code; a wrong one counts as a try. Spaces and dashes are ignored.</summary>
    public static ConfirmResult Check(User user, string? input, DateTime now)
    {
        if (user.ConfirmCodeHash is null || user.ConfirmAttempts >= MaxAttempts) return ConfirmResult.TooManyTries;
        if (user.ConfirmCodeExpiresAt is not { } expires || expires <= now) return ConfirmResult.Expired;

        var digits = new string((input ?? string.Empty).Where(char.IsAsciiDigit).ToArray());
        var matches = digits.Length == 6 && CryptographicOperations.FixedTimeEquals(
            Encoding.ASCII.GetBytes(Hash(user.Id, digits)),
            Encoding.ASCII.GetBytes(user.ConfirmCodeHash));
        if (matches) return ConfirmResult.Ok;

        user.ConfirmAttempts++;
        return user.ConfirmAttempts >= MaxAttempts ? ConfirmResult.TooManyTries : ConfirmResult.Wrong;
    }

    public static bool CanResend(User user, DateTime now) =>
        user.ConfirmCodesSent < MaxCodes &&
        (user.ConfirmCodeSentAt is not { } sent || now - sent >= ResendCooldown);

    /// <summary>Marks the account confirmed and forgets the code.</summary>
    public static void Confirm(User user)
    {
        user.EmailConfirmed = true;
        user.ConfirmCodeHash = null;
        user.ConfirmCodeExpiresAt = null;
        user.ConfirmCodeSentAt = null;
        user.ConfirmAttempts = 0;
        user.ConfirmCodesSent = 0;
    }

    private static string Hash(int userId, string code) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{userId}:{code}"))).ToLowerInvariant();
}
