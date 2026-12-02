using System.Text.Json;

namespace Vawes.Services;

/// <summary>
/// Last.fm provider. Requires a (free) API key: set <c>LastFm:ApiKey</c>.
/// When unset, the provider is a no-op. Last.fm's autocorrect tolerates small
/// spelling mistakes; images that are empty or the well-known placeholder are
/// skipped.
/// </summary>
public sealed class LastFmArtworkLookup(
    HttpClient httpClient,
    IConfiguration configuration,
    ILogger<LastFmArtworkLookup> logger) : IArtworkLookup
{
    // Last.fm's star placeholder image hash (it serves a generic star).
    private const string PlaceholderHash = "2a96cbd8b46e4472f0f5f8e9bb6cb1d9";
    private const string Base = "http://ws.audioscrobbler.com/2.0/";

    private string? ApiKey => configuration["LastFm:ApiKey"];
    private bool Enabled => !string.IsNullOrWhiteSpace(ApiKey);

    public async Task<string?> FindAlbumCoverAsync(
        string album,
        string artist,
        CancellationToken cancellationToken)
    {
        if (!Enabled || string.IsNullOrWhiteSpace(album) || string.IsNullOrWhiteSpace(artist)) return null;

        var url = $"{Base}?method=album.getinfo&artist={Uri.EscapeDataString(ArtworkText.PrimaryArtist(artist))}" +
                  $"&album={Uri.EscapeDataString(album)}&autocorrect=1&api_key={ApiKey}&format=json";
        using var document = await GetJsonAsync(url, cancellationToken);
        if (document is null) return null;
        if (!document.RootElement.TryGetProperty("album", out var albumElement) ||
            albumElement.ValueKind != JsonValueKind.Object)
            return null;

        // Guard against a corrected match pointing at something unrelated.
        var title = GetString(albumElement, "name");
        if (!string.IsNullOrWhiteSpace(title) && !ArtworkText.SameTitle(album, title)) return null;

        return ExtractImage(albumElement);
    }

    public async Task<string?> FindTrackImageAsync(
        string track,
        string artist,
        string? album,
        CancellationToken cancellationToken)
    {
        if (!Enabled || string.IsNullOrWhiteSpace(track) || string.IsNullOrWhiteSpace(artist)) return null;

        var url = $"{Base}?method=track.getinfo&artist={Uri.EscapeDataString(ArtworkText.PrimaryArtist(artist))}" +
                  $"&track={Uri.EscapeDataString(track)}&autocorrect=1&api_key={ApiKey}&format=json";
        using var document = await GetJsonAsync(url, cancellationToken);
        if (document is null) return null;
        if (!document.RootElement.TryGetProperty("track", out var trackElement) ||
            trackElement.ValueKind != JsonValueKind.Object)
            return null;

        var title = GetString(trackElement, "name");
        if (!string.IsNullOrWhiteSpace(title) && !ArtworkText.SameTitle(track, title)) return null;

        // Prefer the track's own image; fall back to its album image.
        var image = ExtractImage(trackElement);
        if (!string.IsNullOrWhiteSpace(image)) return image;
        if (trackElement.TryGetProperty("album", out var albumElement) && albumElement.ValueKind == JsonValueKind.Object)
            return ExtractImage(albumElement);
        return null;
    }

    private async Task<JsonDocument?> GetJsonAsync(string url, CancellationToken cancellationToken)
    {
        try
        {
            using var response = await httpClient.GetAsync(url, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning("Last.fm returned HTTP {StatusCode}.", response.StatusCode);
                return null;
            }
            await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
            return await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
        }
        catch (Exception exception) when (exception is HttpRequestException or TaskCanceledException or JsonException)
        {
            logger.LogWarning(exception, "Last.fm artwork lookup failed.");
            return null;
        }
    }

    private static string? ExtractImage(JsonElement element)
    {
        if (!element.TryGetProperty("image", out var images) || images.ValueKind != JsonValueKind.Array)
            return null;
        // Largest first is unusual for Last.fm; take any non-empty, prefer "extralarge"/"mega".
        string? fallback = null;
        foreach (var image in images.EnumerateArray())
        {
            var url = GetString(image, "#text");
            if (string.IsNullOrWhiteSpace(url) || url.Contains(PlaceholderHash)) continue;
            var size = GetString(image, "size") ?? string.Empty;
            if (size is "extralarge" or "mega" or "large") return url;
            fallback ??= url;
        }
        return fallback;
    }

    private static string? GetString(JsonElement element, string name) =>
        element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;
}
