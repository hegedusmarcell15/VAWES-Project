namespace Vawes.Services;

/// <summary>
/// Tries each provider in order and returns the first reliable image found.
/// Order places open-source providers first; proprietary ones are fallbacks.
/// </summary>
public sealed class ChainedArtworkLookup(params IArtworkLookup[] providers) : IArtworkLookup
{
    private readonly IReadOnlyList<IArtworkLookup> providers =
        providers?.Where(p => p is not null).ToArray() ?? Array.Empty<IArtworkLookup>();

    public async Task<string?> FindAlbumCoverAsync(
        string album,
        string artist,
        CancellationToken cancellationToken)
    {
        foreach (var provider in providers)
        {
            try
            {
                var result = await provider.FindAlbumCoverAsync(album, artist, cancellationToken);
                if (!string.IsNullOrWhiteSpace(result)) return result;
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                throw;
            }
            catch
            {
                // A provider failing must never break the chain or the request.
            }
        }
        return null;
    }

    public async Task<string?> FindTrackImageAsync(
        string track,
        string artist,
        string? album,
        CancellationToken cancellationToken)
    {
        foreach (var provider in providers)
        {
            try
            {
                var result = await provider.FindTrackImageAsync(track, artist, album, cancellationToken);
                if (!string.IsNullOrWhiteSpace(result)) return result;
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                throw;
            }
            catch
            {
                // A provider failing must never break the chain or the request.
            }
        }
        return null;
    }
}
