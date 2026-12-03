namespace Vawes.Services;

/// <summary>
/// Sources artwork for tracks. Implementations wrap an external music-artwork
/// API and must return <c>null</c> (never throw) when nothing reliable is found
/// or the provider is unavailable.
/// </summary>
public interface IArtworkLookup
{
    /// <summary>Find a cover image URL for an album, or <c>null</c>.</summary>
    Task<string?> FindAlbumCoverAsync(
        string album,
        string artist,
        CancellationToken cancellationToken);

    /// <summary>
    /// Find an image URL for a single track, or <c>null</c>. Implementations
    /// typically resolve the track to its release and return release artwork.
    /// </summary>
    Task<string?> FindTrackImageAsync(
        string track,
        string artist,
        string? album,
        CancellationToken cancellationToken);
}
