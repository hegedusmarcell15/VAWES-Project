using System.Net;
using System.Net.Sockets;

namespace Vawes.Services;

/// <summary>
/// Ingests external cover images: downloads once server-side, verifies the
/// bytes really are an image (magic-byte sniffing — many hosts omit
/// Content-Type), enforces a size cap, stores it in our own storage and
/// returns the self-hosted API-relative URL. Admin/user-triggered only.
/// Never re-ingests our own self-hosted paths. Returns <c>null</c> on any
/// failure (nothing is stored, nothing is invented).
/// </summary>
public sealed class CoverImageStore(HttpClient httpClient, MusicStorage musicStorage, ILogger<CoverImageStore> logger)
{
    public const long MaxImageBytes = 5 * 1024 * 1024;

    public async Task<string?> IngestSongCoverAsync(int songId, string url, CancellationToken cancellationToken)
    {
        var image = await DownloadImageAsync(url, cancellationToken);
        if (image is null) return null;
        var target = musicStorage.CreateCoverUploadPath(songId, image.Extension);
        await File.WriteAllBytesAsync(target, image.Bytes, cancellationToken);
        return $"/api/songs/{songId}/cover-image";
    }

    public async Task<string?> IngestAlbumCoverAsync(int albumId, string url, CancellationToken cancellationToken)
    {
        var image = await DownloadImageAsync(url, cancellationToken);
        if (image is null) return null;
        var target = musicStorage.CreateAlbumCoverUploadPath(albumId, image.Extension);
        await File.WriteAllBytesAsync(target, image.Bytes, cancellationToken);
        return $"/api/albums/{albumId}/cover-image";
    }

    public async Task<string?> IngestPlaylistCoverAsync(int playlistId, string url, CancellationToken cancellationToken)
    {
        var image = await DownloadImageAsync(url, cancellationToken);
        if (image is null) return null;
        var target = musicStorage.CreatePlaylistCoverUploadPath(playlistId, image.Extension);
        await File.WriteAllBytesAsync(target, image.Bytes, cancellationToken);
        return $"/api/playlists/{playlistId}/cover-image";
    }

    public async Task<string?> IngestUserCoverAsync(int userId, string kind, string url, CancellationToken cancellationToken)
    {
        var image = await DownloadImageAsync(url, cancellationToken);
        if (image is null) return null;
        var target = musicStorage.CreateUserCoverUploadPath(userId, kind, image.Extension);
        await File.WriteAllBytesAsync(target, image.Bytes, cancellationToken);
        return $"/api/profiles/{userId}/{kind}";
    }

    public async Task<string?> IngestArtistCoverAsync(int artistId, string url, CancellationToken cancellationToken)
    {
        var image = await DownloadImageAsync(url, cancellationToken);
        if (image is null) return null;
        var target = musicStorage.CreateArtistCoverUploadPath(artistId, image.Extension);
        await File.WriteAllBytesAsync(target, image.Bytes, cancellationToken);
        return $"/api/artists/{artistId}/cover-image";
    }

    public static bool IsValidHttpUrl(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return false;
        return Uri.TryCreate(value.Trim(), UriKind.Absolute, out var uri) &&
               (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps);
    }

    // Never re-ingest our own self-hosted artwork, relative paths or data URLs.
    public static bool IsSelfHosted(string value)
    {
        var v = value.Trim();
        if (v.StartsWith("/api/", StringComparison.OrdinalIgnoreCase)) return true;
        if (v.StartsWith("data:", StringComparison.OrdinalIgnoreCase)) return true;
        if (v.Contains("/cover-image", StringComparison.OrdinalIgnoreCase)) return true;
        return false;
    }

    private async Task<CoverImage?> DownloadImageAsync(string url, CancellationToken cancellationToken)
    {
        if (!IsValidHttpUrl(url) || !IsPubliclyRoutable(url)) return null;
        try
        {
            using var response = await httpClient.GetAsync(url.Trim(), HttpCompletionOption.ResponseHeadersRead, cancellationToken);
            if (!response.IsSuccessStatusCode) return null;

            if (response.Content.Headers.ContentLength is long length && length > MaxImageBytes) return null;

            await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
            // Read at most MaxImageBytes + 1 to reject oversize bodies.
            var buffer = new byte[MaxImageBytes + 1];
            var total = 0;
            int read;
            while (total < buffer.Length &&
                   (read = await stream.ReadAsync(buffer.AsMemory(total, buffer.Length - total), cancellationToken)) > 0)
                total += read;
            if (total > MaxImageBytes || total == 0) return null;

            var bytes = new byte[total];
            Array.Copy(buffer, bytes, total);

            var extension = SniffImageExtension(bytes);
            if (extension is null)
            {
                logger.LogWarning("Rejected cover URL {Url}: not a recognised image.", url);
                return null;
            }
            return new CoverImage(bytes, extension);
        }
        catch (Exception exception) when (
            exception is HttpRequestException or TaskCanceledException or IOException &&
            !cancellationToken.IsCancellationRequested)
        {
            logger.LogWarning(exception, "Failed to ingest cover image from {Url}.", url);
            return null;
        }
    }

    private static bool IsPubliclyRoutable(string url)
    {
        if (!Uri.TryCreate(url.Trim(), UriKind.Absolute, out var uri)) return false;
        var host = uri.Host;
        if (string.Equals(host, "localhost", StringComparison.OrdinalIgnoreCase)) return false;
        if (IPAddress.TryParse(host, out var ip))
        {
            if (IPAddress.IsLoopback(ip)) return false;
            if (ip.AddressFamily == AddressFamily.InterNetwork)
            {
                var b = ip.GetAddressBytes();
                // 0.0.0.0/8, 10/8, 127/8, 169.254/16, 172.16/12, 192.168/16
                if (b[0] == 0 || b[0] == 10 || b[0] == 127) return false;
                if (b[0] == 169 && b[1] == 254) return false;
                if (b[0] == 172 && b[1] >= 16 && b[1] <= 31) return false;
                if (b[0] == 192 && b[1] == 168) return false;
            }
            if (ip.IsIPv6LinkLocal || ip.IsIPv6SiteLocal || IPAddress.IPv6Loopback.Equals(ip)) return false;
        }
        return true;
    }

    private static string? SniffImageExtension(byte[] b)
    {
        // PNG
        if (b.Length >= 8 && b[0] == 0x89 && b[1] == 0x50 && b[2] == 0x4E && b[3] == 0x47 &&
            b[4] == 0x0D && b[5] == 0x0A && b[6] == 0x1A && b[7] == 0x0A) return ".png";
        // JPEG
        if (b.Length >= 3 && b[0] == 0xFF && b[1] == 0xD8 && b[2] == 0xFF) return ".jpg";
        // GIF
        if (b.Length >= 6 && b[0] == (byte)'G' && b[1] == (byte)'I' && b[2] == (byte)'F' && b[3] == (byte)'8') return ".gif";
        // WEBP (RIFF....WEBP)
        if (b.Length >= 12 && b[0] == (byte)'R' && b[1] == (byte)'I' && b[2] == (byte)'F' && b[3] == (byte)'F' &&
            b[8] == (byte)'W' && b[9] == (byte)'E' && b[10] == (byte)'B' && b[11] == (byte)'P') return ".webp";
        return null;
    }

    private sealed record CoverImage(byte[] Bytes, string Extension);
}
