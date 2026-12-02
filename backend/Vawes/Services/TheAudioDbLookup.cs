using System.Text.Json;

namespace Vawes.Services;

/// <summary>
/// TheAudioDB provider. A free community music database; no API key required
/// (an optional <c>AudioDb:ApiKey</c> can be set for a premium account, the
/// public test key "123" is used otherwise). Adds another artwork source.
/// Titles/artists are matched with the same accent-insensitive fuzzy rules.
/// </summary>
public sealed class TheAudioDbLookup(
    HttpClient httpClient,
    IConfiguration configuration,
    ILogger<TheAudioDbLookup> logger) : IArtworkLookup
{
    private string Key => configuration["AudioDb:ApiKey"] is { Length: > 0 } key ? key : "123";
    private string Base => $"https://www.theaudiodb.com/api/v1/json/{Key}";

    public async Task<string?> FindAlbumCoverAsync(
        string album,
        string artist,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(album) || string.IsNullOrWhiteSpace(artist)) return null;

        var url = $"{Base}/searchalbum.php?s={Uri.EscapeDataString(ArtworkText.PrimaryArtist(artist))}&a={Uri.EscapeDataString(album)}";
        using var document = await GetJsonAsync(url, cancellationToken);
        if (document is null) return null;
        if (!document.RootElement.TryGetProperty("album", out var albums) || albums.ValueKind != JsonValueKind.Array)
            return null;

        string? best = null;
        var bestScore = 0d;
        foreach (var item in albums.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.Object) continue;
            var title = GetString(item, "strAlbum");
            var resultArtist = GetString(item, "strArtist");
            var thumb = GetString(item, "strAlbumThumb");
            if (string.IsNullOrWhiteSpace(thumb)) continue;
            if (!ArtworkText.SameTitle(album, title)) continue;
            if (!ArtworkText.SameArtist(artist, resultArtist)) continue;

            var score = ArtworkText.Normalize(title) == ArtworkText.Normalize(album) ? 2d : 1d;
            if (score > bestScore)
            {
                bestScore = score;
                best = thumb;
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
        if (string.IsNullOrWhiteSpace(track) || string.IsNullOrWhiteSpace(artist)) return null;

        var url = $"{Base}/searchtrack.php?s={Uri.EscapeDataString(ArtworkText.PrimaryArtist(artist))}&t={Uri.EscapeDataString(track)}";
        using var document = await GetJsonAsync(url, cancellationToken);
        if (document is null) return null;
        if (!document.RootElement.TryGetProperty("track", out var tracks) || tracks.ValueKind != JsonValueKind.Array)
            return null;

        foreach (var item in tracks.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.Object) continue;
            var title = GetString(item, "strTrack");
            var resultArtist = GetString(item, "strArtist");
            if (!ArtworkText.SameTitle(track, title)) continue;
            if (!ArtworkText.SameArtist(artist, resultArtist)) continue;

            var trackThumb = GetString(item, "strTrackThumb");
            if (!string.IsNullOrWhiteSpace(trackThumb)) return trackThumb;

            // Otherwise resolve the linked album's artwork.
            var idAlbum = GetString(item, "idAlbum");
            if (!string.IsNullOrWhiteSpace(idAlbum))
            {
                var albumThumb = await GetAlbumThumbAsync(idAlbum, cancellationToken);
                if (!string.IsNullOrWhiteSpace(albumThumb)) return albumThumb;
            }

            var inlineAlbumThumb = GetString(item, "strAlbumThumb");
            if (!string.IsNullOrWhiteSpace(inlineAlbumThumb)) return inlineAlbumThumb;
        }
        return null;
    }

    private async Task<string?> GetAlbumThumbAsync(string idAlbum, CancellationToken cancellationToken)
    {
        using var document = await GetJsonAsync($"{Base}/album.php?m={Uri.EscapeDataString(idAlbum)}", cancellationToken);
        if (document is null) return null;
        if (!document.RootElement.TryGetProperty("album", out var albums) || albums.ValueKind != JsonValueKind.Array)
            return null;
        foreach (var album in albums.EnumerateArray())
        {
            var thumb = GetString(album, "strAlbumThumb");
            if (!string.IsNullOrWhiteSpace(thumb)) return thumb;
        }
        return null;
    }

    private async Task<JsonDocument?> GetJsonAsync(string url, CancellationToken cancellationToken)
    {
        try
        {
            using var response = await httpClient.GetAsync(url, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning("TheAudioDB returned HTTP {StatusCode}.", response.StatusCode);
                return null;
            }
            await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
            return await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
        }
        catch (Exception exception) when (exception is HttpRequestException or TaskCanceledException or JsonException)
        {
            logger.LogWarning(exception, "TheAudioDB artwork lookup failed.");
            return null;
        }
    }

    private static string? GetString(JsonElement element, string name) =>
        element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;
}
