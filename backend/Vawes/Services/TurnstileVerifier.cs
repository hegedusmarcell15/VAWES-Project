using System.Text.Json.Serialization;

namespace Vawes.Services;

/// <summary>Checks the Cloudflare Turnstile "are you human" token sent with the signup form.</summary>
public interface ITurnstileVerifier
{
    Task<bool> VerifyAsync(string? token, string? remoteIp, CancellationToken cancellationToken);
}

/// <summary>
/// Asks Cloudflare whether a Turnstile token is genuine. Without a secret key every check fails, so a
/// server that was never given its keys refuses signups instead of letting bots through.
/// </summary>
public sealed class TurnstileVerifier(HttpClient http, IConfiguration configuration, ILogger<TurnstileVerifier> logger)
    : ITurnstileVerifier
{
    private const string VerifyUrl = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

    public async Task<bool> VerifyAsync(string? token, string? remoteIp, CancellationToken cancellationToken)
    {
        var secret = configuration["Turnstile:SecretKey"];
        if (string.IsNullOrWhiteSpace(secret))
        {
            logger.LogError("Turnstile:SecretKey is not set, so every signup is refused. Add TURNSTILE_SECRET_KEY to backend/.env.");
            return false;
        }
        if (string.IsNullOrWhiteSpace(token) || token.Length > 2048) return false;

        var form = new Dictionary<string, string> { ["secret"] = secret, ["response"] = token };
        if (!string.IsNullOrWhiteSpace(remoteIp)) form["remoteip"] = remoteIp;

        try
        {
            using var response = await http.PostAsync(VerifyUrl, new FormUrlEncodedContent(form), cancellationToken);
            if (!response.IsSuccessStatusCode) return false;
            var result = await response.Content.ReadFromJsonAsync<SiteVerifyResponse>(cancellationToken);
            return result?.Success == true;
        }
        catch (Exception exception) when (exception is not OperationCanceledException || !cancellationToken.IsCancellationRequested)
        {
            logger.LogWarning(exception, "Turnstile verification could not reach Cloudflare.");
            return false;
        }
    }

    private sealed record SiteVerifyResponse([property: JsonPropertyName("success")] bool Success);
}
