using System.Collections.Concurrent;
using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;

namespace Vawes.Services;

/// <summary>
/// Deezer provider. Deezer has excellent Hungarian coverage and needs no API
/// key. Queries are sent as free text (the fielded syntax misses tracks whose
/// stored artist is a featured-artist list) and every candidate is checked with
/// accent-insensitive fuzzy matching before its artwork is accepted.
/// </summary>
public sealed class DeezerArtworkLookup(
    HttpClient httpClient,
    IMemoryCache cache,
    ILogger<DeezerArtworkLookup> logger) : IArtworkLookup
{
    private static readonly TimeSpan CacheLifetime = TimeSpan.FromHours(12);
    private readonly ConcurrentDictionary<string, SemaphoreSlim> lookupLocks = new(StringComparer.Ordinal);

    public Task<string?> FindAlbumCoverAsync(
        string album,
        string artist,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(album) || string.IsNullOrWhiteSpace(artist))
            return Task.FromResult<string?>(null);

        var cacheKey = $"deezer:album:{ArtworkText.Normalize(artist)}:{ArtworkText.Normalize(album)}";
        return Cached(cacheKey, () => FindAlbumCoverUncached(album, artist, cancellationToken));
    }

    public Task<string?> FindTrackImageAsync(
        string track,
        string artist,
        string? album,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(track) || string.IsNullOrWhiteSpace(artist))
            return Task.FromResult<string?>(null);

        var cacheKey = $"deezer:track:{ArtworkText.Normalize(artist)}:{ArtworkText.Normalize(track)}";
        return Cached(cacheKey, () => FindTrackImageUncached(track, artist, album, cancellationToken));
    }

    private async Task<string?> Cached(string cacheKey, Func<Task<string?>> factory)
    {
        if (cache.TryGetValue(cacheKey, out string? cached)) return cached;
        var gate = lookupLocks.GetOrAdd(cacheKey, _ => new SemaphoreSlim(1, 1));
        await gate.WaitAsync();        try
        {
            if (cache.TryGetValue(cacheKey, out cached)) return cached;
            var value = await factory();
            cache.Set(cacheKey, value, CacheLifetime);
            return value;
        }
        finally
        {
            gate.Release();
        }
    }

    private async Task<string?> FindTrackImageUncached(
        string track,
        string artist,
        string? album,
        CancellationToken cancellationToken)
    {
        var primary = ArtworkText.PrimaryArtist(artist);
        var queries = new List<string> { $"{track} {primary}" };
        if (!string.IsNullOrWhiteSpace(album)) queries.Add($"{album} {primary}");

        foreach (var query in queries)
        {
            var results = await SearchAsync(
                $"https://api.deezer.com/search?q={Uri.EscapeDataString(query)}&limit=20",
                "data",
                cancellationToken);
            if (results is null) continue;

            string? bestCover = null;
            var bestScore = 0d;

            foreach (var item in results)
            {
                if (item.ValueKind != JsonValueKind.Object) continue;
                var title = GetString(item, "title");
                var resultArtist = GetNestedString(item, "artist", "name");
                var resultAlbum = GetNestedString(item, "album", "title");
                var cover = GetNestedString(item, "album", "cover_xl")
                            ?? GetNestedString(item, "album", "cover_big")
                            ?? GetNestedString(item, "album", "cover_medium");
                if (string.IsNullOrWhiteSpace(cover)) continue;

                // The album query returns album titles in `title`, so compare
                // against whichever field makes the strongest match.
                var titleMatches = ArtworkText.SameTitle(track, title) ||
                                   (!string.IsNullOrWhiteSpace(album) && ArtworkText.SameTitle(album, title));
                if (!titleMatches) continue;
                if (!ArtworkText.SameArtist(artist, resultArtist)) continue;

                var score = 0d;
                if (ArtworkText.SameTitle(track, title)) score += 3;
                if (!string.IsNullOrWhiteSpace(album) && ArtworkText.SameAlbum(album, resultAlbum)) score += 1.5;
                if (GetInt(item, "duration") is int duration && duration > 0)
                {
                    // No duration on the DTO here; prefer longer, more complete
                    // releases only as a weak tie-breaker.
                    score += 0.0001 * duration;
                }

                if (score > bestScore)
                {
                    bestScore = score;
                    bestCover = cover;
                }
            }

            if (!string.IsNullOrWhiteSpace(bestCover)) return bestCover;
        }
        return null;
    }

    private async Task<string?> FindAlbumCoverUncached(
        string album,
        string artist,
        CancellationToken cancellationToken)
    {
        var primary = ArtworkText.PrimaryArtist(artist);
        var results = await SearchAsync(
            $"https://api.deezer.com/search/album?q={Uri.EscapeDataString($"{album} {primary}")}&limit=20",
            "data",
            cancellationToken);
        if (results is null) return null;

        string? bestCover = null;
        var bestScore = 0d;
        foreach (var item in results)
        {
            if (item.ValueKind != JsonValueKind.Object) continue;
            var title = GetString(item, "title");
            var resultArtist = GetNestedString(item, "artist", "name");
            var cover = GetString(item, "cover_xl")
                        ?? GetString(item, "cover_big")
                        ?? GetString(item, "cover_medium");
            if (string.IsNullOrWhiteSpace(cover)) continue;
            if (!ArtworkText.SameTitle(album, title)) continue;
            if (!ArtworkText.SameArtist(artist, resultArtist)) continue;

            var score = ArtworkText.Normalize(title) == ArtworkText.Normalize(album) ? 2d : 1d;
            if (score > bestScore)
            {
                bestScore = score;
                bestCover = cover;
            }
        }
        return bestCover;
    }

    private async Task<List<JsonElement>?> SearchAsync(
        string url,
        string property,
        CancellationToken cancellationToken)
    {
        try
        {
            using var response = await httpClient.GetAsync(url, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning("Deezer returned HTTP {StatusCode}.", response.StatusCode);
                return null;
            }

            await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
            using var document = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
            if (!document.RootElement.TryGetProperty(property, out var results) ||
                results.ValueKind != JsonValueKind.Array)
                return null;

            return results.EnumerateArray()
                .Where(element => element.ValueKind == JsonValueKind.Object)
                .Select(element => element.Clone())
                .ToList();
        }
        catch (HttpRequestException exception)
        {
            logger.LogWarning(exception, "Deezer artwork lookup failed.");
            return null;
        }
        catch (TaskCanceledException exception) when (!cancellationToken.IsCancellationRequested)
        {
            logger.LogWarning(exception, "Deezer artwork lookup timed out.");
            return null;
        }
        catch (JsonException exception)
        {
            logger.LogWarning(exception, "Deezer returned an invalid response.");
            return null;
        }
    }

    private static string? GetString(JsonElement element, string name) =>
        element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;

    private static string? GetNestedString(JsonElement element, string parent, string name) =>
        element.TryGetProperty(parent, out var nested) && nested.ValueKind == JsonValueKind.Object
            ? GetString(nested, name)
            : null;

    private static int? GetInt(JsonElement element, string name) =>
        element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.Number &&
        value.TryGetInt32(out var number)
            ? number
            : null;
}
