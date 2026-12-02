using System.Collections.Concurrent;
using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;

namespace Vawes.Services;

/// <summary>
/// Apple iTunes Search API provider. No key required, broad catalogue and good
/// artwork quality. Used after Deezer and before the slower MusicBrainz chain.
/// The public endpoint rate-limits aggressively, so a 403/429 puts the provider
/// on a cool-down instead of stalling the whole backfill.
/// </summary>
public sealed class ItunesArtworkLookup(
    HttpClient httpClient,
    IMemoryCache cache,
    ILogger<ItunesArtworkLookup> logger) : IArtworkLookup
{
    private static readonly TimeSpan CacheLifetime = TimeSpan.FromHours(12);
    private static readonly TimeSpan RateLimitCooldown = TimeSpan.FromMinutes(10);
    private static long rateLimitedUntilTicks;
    private readonly ConcurrentDictionary<string, SemaphoreSlim> lookupLocks = new(StringComparer.Ordinal);

    public Task<string?> FindAlbumCoverAsync(
        string album,
        string artist,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(album) || string.IsNullOrWhiteSpace(artist))
            return Task.FromResult<string?>(null);

        var cacheKey = $"itunes:album:{ArtworkText.Normalize(artist)}:{ArtworkText.Normalize(album)}";
        return Cached(cacheKey, () => LookupAsync("album", album, artist, null, cancellationToken));
    }

    public Task<string?> FindTrackImageAsync(
        string track,
        string artist,
        string? album,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(track) || string.IsNullOrWhiteSpace(artist))
            return Task.FromResult<string?>(null);

        var cacheKey = $"itunes:track:{ArtworkText.Normalize(artist)}:{ArtworkText.Normalize(track)}";
        return Cached(cacheKey, () => LookupAsync("song", track, artist, album, cancellationToken));
    }

    private async Task<string?> Cached(string cacheKey, Func<Task<string?>> factory)
    {
        if (cache.TryGetValue(cacheKey, out string? cached)) return cached;
        var gate = lookupLocks.GetOrAdd(cacheKey, _ => new SemaphoreSlim(1, 1));
        await gate.WaitAsync();
        try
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

    private async Task<string?> LookupAsync(
        string entity,
        string name,
        string artist,
        string? album,
        CancellationToken cancellationToken)
    {
        if (DateTime.UtcNow.Ticks < Interlocked.Read(ref rateLimitedUntilTicks)) return null;

        var primary = ArtworkText.PrimaryArtist(artist);
        foreach (var country in new[] { "HU", "US" })
        {
            var term = Uri.EscapeDataString($"{name} {primary}");
            var url = $"https://itunes.apple.com/search?term={term}&entity={entity}&limit=20&country={country}";
            var results = await SearchAsync(url, cancellationToken);
            if (results is null) continue;

            string? bestCover = null;
            var bestScore = 0d;

            foreach (var item in results)
            {
                if (item.ValueKind != JsonValueKind.Object) continue;
                var title = entity == "album"
                    ? GetString(item, "collectionName")
                    : GetString(item, "trackName");
                var resultArtist = GetString(item, "artistName");
                var resultAlbum = GetString(item, "collectionName");
                var artwork = GetString(item, "artworkUrl100");
                if (string.IsNullOrWhiteSpace(title) || string.IsNullOrWhiteSpace(artwork)) continue;
                if (!ArtworkText.SameTitle(entity == "album" ? album ?? name : name, title)) continue;
                if (!ArtworkText.SameArtist(artist, resultArtist)) continue;

                var score = 0d;
                if (ArtworkText.Normalize(title) == ArtworkText.Normalize(entity == "album" ? album ?? name : name))
                    score += 3;
                if (ArtworkText.Normalize(ArtworkText.PrimaryArtist(resultArtist)) ==
                    ArtworkText.Normalize(primary))
                    score += 2;
                if (!string.IsNullOrWhiteSpace(album) && ArtworkText.SameAlbum(album, resultAlbum)) score += 1;

                if (score > bestScore)
                {
                    bestScore = score;
                    bestCover = ResizeArtwork(artwork);
                }
            }

            if (!string.IsNullOrWhiteSpace(bestCover)) return bestCover;
        }
        return null;
    }

    private async Task<List<JsonElement>?> SearchAsync(string url, CancellationToken cancellationToken)
    {
        try
        {
            using var response = await httpClient.GetAsync(url, cancellationToken);
            if (response.StatusCode is System.Net.HttpStatusCode.Forbidden or System.Net.HttpStatusCode.TooManyRequests)
            {
                Interlocked.Exchange(ref rateLimitedUntilTicks, DateTime.UtcNow.Add(RateLimitCooldown).Ticks);
                logger.LogWarning("iTunes rate limited (HTTP {StatusCode}); cooling down for {Minutes} minutes.",
                    response.StatusCode, RateLimitCooldown.TotalMinutes);
                return null;
            }
            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning("iTunes returned HTTP {StatusCode}.", response.StatusCode);
                return null;
            }

            await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
            using var document = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
            if (!document.RootElement.TryGetProperty("results", out var results) ||
                results.ValueKind != JsonValueKind.Array)
                return null;

            return results.EnumerateArray()
                .Where(element => element.ValueKind == JsonValueKind.Object)
                .Select(element => element.Clone())
                .ToList();
        }
        catch (HttpRequestException exception)
        {
            logger.LogWarning(exception, "iTunes artwork lookup failed.");
            return null;
        }
        catch (TaskCanceledException exception) when (!cancellationToken.IsCancellationRequested)
        {
            logger.LogWarning(exception, "iTunes artwork lookup timed out.");
            return null;
        }
        catch (JsonException exception)
        {
            logger.LogWarning(exception, "iTunes returned an invalid response.");
            return null;
        }
    }

    // The API only serves 100x100 URLs, but the same image scales up by
    // swapping the size segment (Apple documents this behaviour).
    private static string ResizeArtwork(string url) =>
        url.Replace("/100x100bb.", "/600x600bb.");

    private static string? GetString(JsonElement element, string name) =>
        element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;
}
