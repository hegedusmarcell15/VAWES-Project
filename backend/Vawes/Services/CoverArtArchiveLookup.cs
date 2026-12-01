using System.Collections.Concurrent;
using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;

namespace Vawes.Services;

/// <summary>
/// Open-source artwork provider. Uses <b>MusicBrainz</b> (open-source music
/// encyclopedia, CC0 data) to resolve a track/album to a MusicBrainz ID and
/// <b>Cover Art Archive</b> (open-source artwork service, part of MusicBrainz)
/// to fetch real cover images. No API key required. Returns <c>null</c> when
/// nothing reliable is found or a provider is temporarily unavailable.
/// </summary>
public sealed class CoverArtArchiveLookup(
    HttpClient httpClient,
    IMemoryCache cache,
    ILogger<CoverArtArchiveLookup> logger) : IArtworkLookup
{
    private const string MusicBrainzBase = "https://musicbrainz.org/ws/2";
    private const string CoverArtArchiveBase = "https://coverartarchive.org";
    private const int MinScore = 80;
    private static readonly TimeSpan CacheLifetime = TimeSpan.FromHours(6);

    private readonly ConcurrentDictionary<string, SemaphoreSlim> lookupLocks = new(StringComparer.Ordinal);

    public Task<string?> FindAlbumCoverAsync(
        string album,
        string artist,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(album) || string.IsNullOrWhiteSpace(artist)) return Task.FromResult<string?>(null);
        var cacheKey = $"cafe:album:{Normalize(artist)}:{Normalize(album)}";
        return Cached(cacheKey, () => FindAlbumCoverUncached(album, artist, cancellationToken));
    }

    public Task<string?> FindTrackImageAsync(
        string track,
        string artist,
        string? album,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(track) || string.IsNullOrWhiteSpace(artist)) return Task.FromResult<string?>(null);
        var cacheKey = $"cafe:track:{Normalize(artist)}:{Normalize(track)}:{Normalize(album)}";
        return Cached(cacheKey, async () =>
        {
            var image = await FindTrackImageUncached(track, artist, cancellationToken);
            if (!string.IsNullOrWhiteSpace(image)) return image;

            // Fall back to album artwork (then a best-effort album match on the
            // track title for singles with no linked release artwork).
            if (!string.IsNullOrWhiteSpace(album))
            {
                var albumCover = await FindAlbumCoverUncached(album, artist, cancellationToken);
                if (!string.IsNullOrWhiteSpace(albumCover)) return albumCover;
            }
            return await FindAlbumCoverUncached(track, artist, cancellationToken);
        });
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

    private async Task<string?> FindAlbumCoverUncached(
        string album,
        string artist,
        CancellationToken cancellationToken)
    {
        var query = Uri.EscapeDataString(
            $"releasegroup:\"{Escape(album)}\" AND artist:\"{Escape(artist)}\"");
        var releaseGroups = await SearchMusicBrainzAsync(
            $"release-group?query={query}&fmt=json&limit=5", "release-groups", cancellationToken);

        foreach (var group in releaseGroups)
        {
            if (Score(group) < MinScore) continue;
            var title = GetString(group, "title");
            if (!string.IsNullOrWhiteSpace(title) &&
                !string.Equals(Normalize(title), Normalize(album), StringComparison.Ordinal) &&
                Score(group) < 100)
                continue;

            var mbid = GetString(group, "id");
            if (string.IsNullOrWhiteSpace(mbid)) continue;

            var cover = await TryCoverArtAsync(
                $"{CoverArtArchiveBase}/release-group/{mbid}/front-500", cancellationToken);
            if (!string.IsNullOrWhiteSpace(cover)) return cover;
        }
        return null;
    }

    private async Task<string?> FindTrackImageUncached(
        string track,
        string artist,
        CancellationToken cancellationToken)
    {
        var query = Uri.EscapeDataString(
            $"recording:\"{Escape(track)}\" AND artist:\"{Escape(artist)}\"");
        var recordings = await SearchMusicBrainzAsync(
            $"recording?query={query}&fmt=json&limit=5", "recordings", cancellationToken);

        foreach (var recording in recordings)
        {
            if (Score(recording) < MinScore) continue;
            var title = GetString(recording, "title");
            if (!string.IsNullOrWhiteSpace(title) &&
                !string.Equals(Normalize(title), Normalize(track), StringComparison.Ordinal) &&
                Score(recording) < 100)
                continue;

            if (!recording.TryGetProperty("releases", out var releases) ||
                releases.ValueKind != JsonValueKind.Array)
                continue;

            foreach (var release in releases.EnumerateArray())
            {
                if (release.ValueKind != JsonValueKind.Object) continue;

                var releaseId = GetString(release, "id");
                if (!string.IsNullOrWhiteSpace(releaseId))
                {
                    var cover = await TryCoverArtAsync(
                        $"{CoverArtArchiveBase}/release/{releaseId}/front-500", cancellationToken);
                    if (!string.IsNullOrWhiteSpace(cover)) return cover;
                }

                if (release.TryGetProperty("release-group", out var group) &&
                    group.ValueKind == JsonValueKind.Object)
                {
                    var groupId = GetString(group, "id");
                    if (!string.IsNullOrWhiteSpace(groupId))
                    {
                        var cover = await TryCoverArtAsync(
                            $"{CoverArtArchiveBase}/release-group/{groupId}/front-500", cancellationToken);
                        if (!string.IsNullOrWhiteSpace(cover)) return cover;
                    }
                }
            }
        }
        return null;
    }

    private async Task<IReadOnlyList<JsonElement>> SearchMusicBrainzAsync(
        string relativeUrl,
        string property,
        CancellationToken cancellationToken)
    {
        using var document = await GetJsonAsync($"{MusicBrainzBase}/{relativeUrl}", cancellationToken, retry: true);
        if (document is null) return Array.Empty<JsonElement>();
        if (!document.RootElement.TryGetProperty(property, out var results) ||
            results.ValueKind != JsonValueKind.Array)
            return Array.Empty<JsonElement>();
        // Clone elements so they survive disposal of the JsonDocument.
        return results.EnumerateArray().Select(element => element.Clone()).ToArray();
    }

    private async Task<string?> TryCoverArtAsync(string url, CancellationToken cancellationToken)
    {
        try
        {
            using var response = await httpClient.GetAsync(
                url, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
            if (!response.IsSuccessStatusCode) return null;
            // Return the stable canonical URL; clients follow the redirect to
            // the stored image. We only needed to confirm artwork exists.
            return url;
        }
        catch (HttpRequestException exception)
        {
            logger.LogWarning(exception, "Cover Art Archive request failed.");
            return null;
        }
        catch (TaskCanceledException exception) when (!cancellationToken.IsCancellationRequested)
        {
            logger.LogWarning(exception, "Cover Art Archive request timed out.");
            return null;
        }
    }

    private async Task<JsonDocument?> GetJsonAsync(
        string url,
        CancellationToken cancellationToken,
        bool retry)
    {
        var attempts = retry ? 2 : 1;
        for (var attempt = 0; attempt < attempts; attempt++)
        {
            try
            {
                using var response = await httpClient.GetAsync(url, cancellationToken);

                // MusicBrainz returns 503 under load / when rate limited; retry once.
                if (response.StatusCode == HttpStatusCode.ServiceUnavailable ||
                    response.StatusCode == HttpStatusCode.TooManyRequests)
                {
                    if (attempt + 1 < attempts)
                    {
                        await Task.Delay(TimeSpan.FromSeconds(1), cancellationToken);
                        continue;
                    }
                    logger.LogWarning("MusicBrainz returned HTTP {StatusCode}.", response.StatusCode);
                    return null;
                }

                if (!response.IsSuccessStatusCode)
                {
                    logger.LogWarning("MusicBrainz returned HTTP {StatusCode}.", response.StatusCode);
                    return null;
                }

                await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
                return await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
            }
            catch (HttpRequestException exception)
            {
                logger.LogWarning(exception, "MusicBrainz request failed.");
                if (attempt + 1 < attempts)
                {
                    await Task.Delay(TimeSpan.FromMilliseconds(500), cancellationToken);
                    continue;
                }
                return null;
            }
            catch (TaskCanceledException exception) when (!cancellationToken.IsCancellationRequested)
            {
                logger.LogWarning(exception, "MusicBrainz request timed out.");
                if (attempt + 1 < attempts)
                {
                    await Task.Delay(TimeSpan.FromMilliseconds(500), cancellationToken);
                    continue;
                }
                return null;
            }
            catch (JsonException exception)
            {
                logger.LogWarning(exception, "MusicBrainz returned an invalid response.");
                return null;
            }
        }
        return null;
    }

    private static int Score(JsonElement element) =>
        element.TryGetProperty("score", out var score) && score.ValueKind == JsonValueKind.Number
            ? score.GetInt32()
            : 0;

    private static string? GetString(JsonElement element, string name) =>
        element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;

    private static string Escape(string? value)
    {
        var text = value ?? string.Empty;
        // Escape Lucene special characters and quotes used inside a phrase.
        return text.Replace("\\", "\\\\").Replace("\"", "\\\"");
    }

    private static string Normalize(string? value)
    {
        var normalized = (value ?? string.Empty).Normalize(NormalizationForm.FormKC).ToLowerInvariant();
        var withoutPunctuation = new string(normalized.Where(character => !char.IsPunctuation(character)).ToArray());
        return string.Join(" ", withoutPunctuation.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
    }
}
