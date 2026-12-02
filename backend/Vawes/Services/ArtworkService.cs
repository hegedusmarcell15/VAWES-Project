using Microsoft.EntityFrameworkCore;
using Vawes.Models;

namespace Vawes.Services;

public enum ArtworkOutcome
{
    /// <summary>Artwork already present and healthy; nothing was downloaded.</summary>
    Unchanged,
    /// <summary>A new image was stored and the entity was updated in memory.</summary>
    Updated,
    /// <summary>No usable artwork could be resolved from any provider.</summary>
    Missing,
}

/// <summary>
/// Resolves missing artwork and stores it in our own storage.
///
/// Providers only ever hand back third-party URLs. Storing those directly would
/// make the catalogue depend on Deezer/iTunes staying alive and on their CDN
/// allowing hotlinking, so every found image is downloaded once through
/// <see cref="CoverImageStore"/> and the entity is pointed at our own
/// <c>/api/.../cover-image</c> endpoint instead.
///
/// Existing external URLs (legacy uploads) are migrated the same way the first
/// time they are seen, which is what the background backfill uses to heal the
/// catalogue without any manual work.
/// </summary>
public sealed class ArtworkService(
    VaweContext context,
    IArtworkLookup artworkLookup,
    CoverImageStore coverImageStore,
    ILogger<ArtworkService> logger)
{
    public async Task<ArtworkOutcome> EnsureSongArtworkAsync(
        Song song,
        bool force,
        CancellationToken cancellationToken)
    {
        var own = song.CoverUrl;
        if (!force && CoverImageStore.IsSelfHosted(own ?? string.Empty))
            return ArtworkOutcome.Unchanged;

        // The client falls back to the album/artist image, so a healthy parent
        // cover already means this track renders correctly.
        if (!force && string.IsNullOrWhiteSpace(own))
        {
            if (song.Album is not null && !string.IsNullOrWhiteSpace(song.Album.CoverUrl))
            {
                if (CoverImageStore.IsSelfHosted(song.Album.CoverUrl))
                    return ArtworkOutcome.Unchanged;

                var albumIngested = await coverImageStore.IngestAlbumCoverAsync(
                    song.Album.Id, song.Album.CoverUrl, cancellationToken);
                if (!string.IsNullOrWhiteSpace(albumIngested))
                {
                    song.Album.CoverUrl = albumIngested;
                    return ArtworkOutcome.Unchanged;
                }
            }
            else if (!string.IsNullOrWhiteSpace(song.Artist.CoverUrl) &&
                     CoverImageStore.IsSelfHosted(song.Artist.CoverUrl))
            {
                return ArtworkOutcome.Unchanged;
            }
        }

        var candidates = new List<string>();
        // Legacy external URL first: it is the most accurate match we have.
        if (CoverImageStore.IsValidHttpUrl(own) && !CoverImageStore.IsSelfHosted(own!))
            candidates.Add(own!);

        var trackImage = await artworkLookup.FindTrackImageAsync(
            song.Title, song.Artist.Name, song.Album?.Title, cancellationToken);
        if (!string.IsNullOrWhiteSpace(trackImage)) candidates.Add(trackImage);

        if (song.Album is not null && !string.IsNullOrWhiteSpace(song.Album.Title))
        {
            var albumCover = await artworkLookup.FindAlbumCoverAsync(
                song.Album.Title, song.Artist.Name, cancellationToken);
            if (!string.IsNullOrWhiteSpace(albumCover)) candidates.Add(albumCover);
        }

        foreach (var candidate in candidates.Distinct(StringComparer.Ordinal))
        {
            if (CoverImageStore.IsSelfHosted(candidate)) continue;
            var ingested = await coverImageStore.IngestSongCoverAsync(
                song.Id, candidate, cancellationToken);
            if (string.IsNullOrWhiteSpace(ingested)) continue;

            song.CoverUrl = ingested;
            logger.LogInformation("Stored artwork for song {SongId} ({Artist} - {Title}).",
                song.Id, song.Artist.Name, song.Title);
            return ArtworkOutcome.Updated;
        }

        // A dead legacy hotlink must not hide a healthy album/artist cover.
        if (CoverImageStore.IsValidHttpUrl(own) && !CoverImageStore.IsSelfHosted(own!))
            song.CoverUrl = null;

        return ArtworkOutcome.Missing;
    }

    public async Task<ArtworkOutcome> EnsureAlbumArtworkAsync(
        Album album,
        bool force,
        CancellationToken cancellationToken)
    {
        var own = album.CoverUrl;
        if (!force && CoverImageStore.IsSelfHosted(own ?? string.Empty))
            return ArtworkOutcome.Unchanged;

        var candidates = new List<string>();
        if (CoverImageStore.IsValidHttpUrl(own) && !CoverImageStore.IsSelfHosted(own!))
            candidates.Add(own!);

        var found = await artworkLookup.FindAlbumCoverAsync(
            album.Title, album.Artist.Name, cancellationToken);
        if (!string.IsNullOrWhiteSpace(found)) candidates.Add(found);

        foreach (var candidate in candidates.Distinct(StringComparer.Ordinal))
        {
            if (CoverImageStore.IsSelfHosted(candidate)) continue;
            var ingested = await coverImageStore.IngestAlbumCoverAsync(
                album.Id, candidate, cancellationToken);
            if (string.IsNullOrWhiteSpace(ingested)) continue;

            album.CoverUrl = ingested;
            logger.LogInformation("Stored artwork for album {AlbumId} ({Artist} - {Title}).",
                album.Id, album.Artist.Name, album.Title);
            return ArtworkOutcome.Updated;
        }

        return ArtworkOutcome.Missing;
    }

    public async Task<ArtworkOutcome> EnsureArtistArtworkAsync(
        Artist artist,
        bool force,
        CancellationToken cancellationToken)
    {
        var own = artist.CoverUrl;
        if (!force && CoverImageStore.IsSelfHosted(own ?? string.Empty))
            return ArtworkOutcome.Unchanged;

        var candidates = new List<string>();
        if (CoverImageStore.IsValidHttpUrl(own) && !CoverImageStore.IsSelfHosted(own!))
            candidates.Add(own!);

        var albumTitle = artist.Albums.OrderBy(album => album.Id).FirstOrDefault()?.Title;
        if (!string.IsNullOrWhiteSpace(albumTitle))
        {
            var albumCover = await artworkLookup.FindAlbumCoverAsync(
                albumTitle, artist.Name, cancellationToken);
            if (!string.IsNullOrWhiteSpace(albumCover)) candidates.Add(albumCover);
        }

        var trackCover = await artworkLookup.FindTrackImageAsync(
            artist.Name, artist.Name, null, cancellationToken);
        if (!string.IsNullOrWhiteSpace(trackCover)) candidates.Add(trackCover);

        foreach (var candidate in candidates.Distinct(StringComparer.Ordinal))
        {
            if (CoverImageStore.IsSelfHosted(candidate)) continue;
            var ingested = await coverImageStore.IngestArtistCoverAsync(
                artist.Id, candidate, cancellationToken);
            if (string.IsNullOrWhiteSpace(ingested)) continue;

            artist.CoverUrl = ingested;
            logger.LogInformation("Stored artwork for artist {ArtistId} ({Name}).",
                artist.Id, artist.Name);
            return ArtworkOutcome.Updated;
        }

        return ArtworkOutcome.Missing;
    }

    /// <summary>
    /// One pass over the whole catalogue: albums first (shared covers), then
    /// tracks, then artists, so songs inherit the album image instead of
    /// downloading a private copy. Used by the admin bulk refresh and the
    /// background backfill.
    /// </summary>
    public async Task<ArtworkSweepResult> RefreshCatalogueAsync(
        bool force,
        int maxItems,
        CancellationToken cancellationToken)
    {
        var result = new ArtworkSweepResult();

        var albums = await context.Albums
            .Include(album => album.Artist)
            .Where(album => force || album.CoverUrl == null || !album.CoverUrl.StartsWith("/api/"))
            .OrderBy(album => album.Id)
            .Take(maxItems)
            .ToListAsync(cancellationToken);

        foreach (var album in albums)
        {
            cancellationToken.ThrowIfCancellationRequested();
            var outcome = await EnsureAlbumArtworkAsync(album, force, cancellationToken);
            result.Add(outcome);
            await context.SaveChangesAsync(cancellationToken);
        }

        var songs = await context.Songs
            .Include(song => song.Artist)
            .Include(song => song.Album)
            .Where(song => force ||
                song.CoverUrl == null ||
                !song.CoverUrl.StartsWith("/api/"))
            .OrderBy(song => song.Id)
            .Take(maxItems)
            .ToListAsync(cancellationToken);

        foreach (var song in songs)
        {
            cancellationToken.ThrowIfCancellationRequested();
            var outcome = await EnsureSongArtworkAsync(song, force, cancellationToken);
            result.Add(outcome);
            if (outcome == ArtworkOutcome.Updated)
                await context.SaveChangesAsync(cancellationToken);
        }

        var artists = await context.Artists
            .Include(artist => artist.Albums)
            .Where(artist => force || artist.CoverUrl == null || !artist.CoverUrl.StartsWith("/api/"))
            .OrderBy(artist => artist.Id)
            .Take(maxItems)
            .ToListAsync(cancellationToken);

        foreach (var artist in artists)
        {
            cancellationToken.ThrowIfCancellationRequested();
            var outcome = await EnsureArtistArtworkAsync(artist, force, cancellationToken);
            result.Add(outcome);
            if (outcome == ArtworkOutcome.Updated)
                await context.SaveChangesAsync(cancellationToken);
        }

        await context.SaveChangesAsync(cancellationToken);
        return result;
    }
}

public sealed class ArtworkSweepResult
{
    public int Updated { get; private set; }
    public int Missing { get; private set; }
    public int Unchanged { get; private set; }

    public void Add(ArtworkOutcome outcome)
    {
        switch (outcome)
        {
            case ArtworkOutcome.Updated:
                Updated++;
                break;
            case ArtworkOutcome.Missing:
                Missing++;
                break;
            default:
                Unchanged++;
                break;
        }
    }
}
