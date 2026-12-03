using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;

namespace Vawes.Services;

/// <summary>
/// Spotify Web API provider. Strong international catalogue coverage.
///
/// Requires a (free) Spotify app: set <c>Spotify:ClientId</c> and
/// <c>Spotify:ClientSecret</c>. When unset, the provider is a no-op so the rest
/// of the chain still works. Uses the Client Credentials flow; a token is
/// cached in memory until shortly before it expires.
/// </summary>
public sealed class SpotifyArtworkLookup(
    HttpClient httpClient,
    IMemoryCache cache,
    IConfiguration configuration,
    ILogger<SpotifyArtworkLookup> logger) : IArtworkLookup
{
    private const string TokenCacheKey = "spotify:token";
    private readonly SemaphoreSlim tokenLock = new(1, 1);

    private string? ClientId => configuration["Spotify:ClientId"];
    private string? ClientSecret => configuration["Spotify:ClientSecret"];
    private bool Enabled => !string.IsNullOrWhiteSpace(ClientId) && !string.IsNullOrWhiteSpace(ClientSecret);

    public async Task<string?> FindAlbumCoverAsync(
        string album,
        string artist,
        CancellationToken cancellationToken)
    {
        if (!Enabled || string.IsNullOrWhiteSpace(album) || string.IsNullOrWhiteSpace(artist))
            return null;

        var query = $"album:\"{album}\" artist:\"{ArtworkText.PrimaryArtist(artist)}\"";
        var results = await SearchAsync("album", query, cancellationToken);
        if (results is null) return null;

        string? best = null;
        var bestScore = 0d;
        foreach (var item in results)
        {
            if (item.ValueKind != JsonValueKind.Object) continue;
            var title = GetString(item, "name");
            var resultArtist = FirstArtistName(item);
            var image = LargestImage(item);
            if (string.IsNullOrWhiteSpace(image)) continue;
            if (!ArtworkText.SameTitle(album, title)) continue;
            if (!ArtworkText.SameArtist(artist, resultArtist)) continue;

            var score = ArtworkText.Normalize(title) == ArtworkText.Normalize(album) ? 2d : 1d;
            if (score > bestScore)
            {
                bestScore = score;
                best = image;
            }
        }
        return best;
    }

    public async Task<string?> FindTrackImageAsync(
        string track,
        string artist,
        string? album,
        CancellationToken cancellationToken)
    {
        if (!Enabled || string.IsNullOrWhiteSpace(track) || string.IsNullOrWhiteSpace(artist))
            return null;

        var query = $"track:\"{track}\" artist:\"{ArtworkText.PrimaryArtist(artist)}\"";
        var results = await SearchAsync("track", query, cancellationToken);
        if (results is null) return null;

        string? best = null;
        var bestScore = 0d;
        foreach (var item in results)
        {
            if (item.ValueKind != JsonValueKind.Object) continue;
            var title = GetString(item, "name");
            var resultArtist = FirstArtistName(item);
            if (!ArtworkText.SameTitle(track, title)) continue;
            if (!ArtworkText.SameArtist(artist, resultArtist)) continue;

            // A track's artwork is its album image.
            string? image = null;
            if (item.TryGetProperty("album", out var albumElement) && albumElement.ValueKind == JsonValueKind.Object)
                image = LargestImage(albumElement);
            if (string.IsNullOrWhiteSpace(image)) continue;

            var score = 1d;
            if (album is not null &&
                albumElement.ValueKind == JsonValueKind.Object &&
                ArtworkText.SameAlbum(album, GetString(albumElement, "name")))
                score += 1;
            if (ArtworkText.Normalize(title) == ArtworkText.Normalize(track)) score += 1;
            if (score > bestScore)
            {
                bestScore = score;
                best = image;
            }
        }
        return best;
    }

    private async Task<List<JsonElement>?> SearchAsync(string type, string query, CancellationToken cancellationToken)
    {
        var token = await GetAccessTokenAsync(cancellationToken);
        if (token is null) return null;

        var url = $"https://api.spotify.com/v1/search?q={Uri.EscapeDataString(query)}&type={type}&limit=10";
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, url);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            using var response = await httpClient.SendAsync(request, cancellationToken);
            if (response.StatusCode == HttpStatusCode.Unauthorized)
            {
                cache.Remove(TokenCacheKey);
                return null;
            }
            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning("Spotify search returned HTTP {StatusCode}.", response.StatusCode);
                return null;
            }

            await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
            using var document = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
            var property = type == "album" ? "albums" : "tracks";
            if (!document.RootElement.TryGetProperty(property, out var container) ||
                !container.TryGetProperty("items", out var items) ||
                items.ValueKind != JsonValueKind.Array)
                return null;
            return items.EnumerateArray()
                .Where(element => element.ValueKind == JsonValueKind.Object)
                .Select(element => element.Clone())
                .ToList();
        }
        catch (Exception exception) when (exception is HttpRequestException or TaskCanceledException or JsonException)
        {
            logger.LogWarning(exception, "Spotify artwork lookup failed.");
            return null;
        }
    }

    private async Task<string?> GetAccessTokenAsync(CancellationToken cancellationToken)
    {
        if (cache.TryGetValue(TokenCacheKey, out string? token)) return token;
        await tokenLock.WaitAsync();
        try
        {
            if (cache.TryGetValue(TokenCacheKey, out token)) return token;

            using var request = new HttpRequestMessage(HttpMethod.Post, "https://accounts.spotify.com/api/token")
            {
                Content = new FormUrlEncodedContent(new Dictionary<string, string>
                {
                    ["grant_type"] = "client_credentials",
                }),
            };
            var basic = Convert.ToBase64String(Encoding.UTF8.GetBytes($"{ClientId}:{ClientSecret}"));
            request.Headers.Authorization = new AuthenticationHeaderValue("Basic", basic);

            using var response = await httpClient.SendAsync(request, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning("Spotify token request returned HTTP {StatusCode}.", response.StatusCode);
                return null;
            }

            await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
            using var document = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
            if (!document.RootElement.TryGetProperty("access_token", out var accessToken) ||
                accessToken.ValueKind != JsonValueKind.String)
                return null;
            token = accessToken.GetString();
            var expiresIn = document.RootElement.TryGetProperty("expires_in", out var expires) &&
                            expires.ValueKind == JsonValueKind.Number && expires.TryGetInt32(out var seconds)
                ? seconds
                : 3600;
            cache.Set(TokenCacheKey, token, TimeSpan.FromSeconds(Math.Max(30, expiresIn - 60)));
            return token;
        }
        catch (Exception exception) when (exception is HttpRequestException or TaskCanceledException or JsonException)
        {
            logger.LogWarning(exception, "Spotify token request failed.");
            return null;
        }
        finally
        {
            tokenLock.Release();
        }
    }

    private static string? FirstArtistName(JsonElement element)
    {
        if (!element.TryGetProperty("artists", out var artists) || artists.ValueKind != JsonValueKind.Array)
            return null;
        foreach (var artist in artists.EnumerateArray())
        {
            var name = GetString(artist, "name");
            if (!string.IsNullOrWhiteSpace(name)) return name;
        }
        return null;
    }

    private static string? LargestImage(JsonElement element)
    {
        if (!element.TryGetProperty("images", out var images) || images.ValueKind != JsonValueKind.Array)
            return null;
        // Spotify returns images ordered largest-first.
        foreach (var image in images.EnumerateArray())
        {
            var url = GetString(image, "url");
            if (!string.IsNullOrWhiteSpace(url)) return url;
        }
        return null;
    }

    private static string? GetString(JsonElement element, string name) =>
        element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;
}
