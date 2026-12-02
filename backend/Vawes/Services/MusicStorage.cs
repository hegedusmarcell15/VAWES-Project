namespace Vawes.Services;

public sealed class MusicStorage
{
    private readonly string rootPath;

    public MusicStorage(IConfiguration configuration, IWebHostEnvironment environment)
    {
        var configuredPath = configuration["MusicStorage:Directory"];
        rootPath = Path.GetFullPath(string.IsNullOrWhiteSpace(configuredPath)
            ? Path.Combine(environment.ContentRootPath, "..", "storage", "songs")
            : Path.IsPathRooted(configuredPath)
                ? configuredPath
                : Path.Combine(environment.ContentRootPath, configuredPath));
    }

    public string RootPath => rootPath;

    public string CreateUploadPath()
    {
        var uploadsDirectory = Path.Combine(rootPath, "uploads");
        Directory.CreateDirectory(uploadsDirectory);
        return Path.Combine(uploadsDirectory, $"{Guid.NewGuid():N}.mp3");
    }

    public string GetDatabasePath(string fullPath) =>
        $"uploads/{Path.GetFileName(fullPath)}";

    public string CreateCoverUploadPath(int songId, string extension)
    {
        var coversDirectory = Path.Combine(rootPath, "covers");
        Directory.CreateDirectory(coversDirectory);
        // One image per song: clear any previously uploaded cover first.
        foreach (var existing in Directory.EnumerateFiles(coversDirectory, $"{songId}.*"))
            File.Delete(existing);
        return Path.Combine(coversDirectory, $"{songId}{extension}");
    }

    public string CreateUserCoverUploadPath(int userId, string kind, string extension)
    {
        var coversDirectory = Path.Combine(rootPath, "covers");
        Directory.CreateDirectory(coversDirectory);
        var prefix = $"user-{userId}-{kind}";
        foreach (var existing in Directory.EnumerateFiles(coversDirectory, $"{prefix}.*"))
            File.Delete(existing);
        return Path.Combine(coversDirectory, $"{prefix}{extension}");
    }

    public bool TryResolveUserCoverPath(int userId, string kind, out string fullPath, out string contentType)
    {
        fullPath = string.Empty;
        contentType = string.Empty;
        var coversDirectory = Path.Combine(rootPath, "covers");
        if (!Directory.Exists(coversDirectory)) return false;

        var coversRootWithSeparator = coversDirectory.EndsWith(Path.DirectorySeparatorChar)
            ? coversDirectory
            : coversDirectory + Path.DirectorySeparatorChar;
        var prefix = $"user-{userId}-{kind}.";

        foreach (var candidate in Directory.EnumerateFiles(coversDirectory, $"user-{userId}-{kind}.*"))
        {
            var resolved = Path.GetFullPath(candidate);
            if (!resolved.StartsWith(coversRootWithSeparator, StringComparison.OrdinalIgnoreCase)) continue;
            var mime = ImageContentType(Path.GetExtension(resolved));
            if (mime is null) continue;
            fullPath = resolved;
            contentType = mime;
            return true;
        }
        return false;
    }

    public string CreateArtistCoverUploadPath(int artistId, string extension)
    {
        var coversDirectory = Path.Combine(rootPath, "covers");
        Directory.CreateDirectory(coversDirectory);
        var prefix = $"artist-{artistId}";
        foreach (var existing in Directory.EnumerateFiles(coversDirectory, $"{prefix}.*"))
            File.Delete(existing);
        return Path.Combine(coversDirectory, $"{prefix}{extension}");
    }

    public string CreateAlbumCoverUploadPath(int albumId, string extension)
    {
        var coversDirectory = Path.Combine(rootPath, "covers");
        Directory.CreateDirectory(coversDirectory);
        var prefix = $"album-{albumId}";
        foreach (var existing in Directory.EnumerateFiles(coversDirectory, $"{prefix}.*"))
            File.Delete(existing);
        return Path.Combine(coversDirectory, $"{prefix}{extension}");
    }

    public bool TryResolveAlbumCoverPath(int albumId, out string fullPath, out string contentType)
    {
        fullPath = string.Empty;
        contentType = string.Empty;
        var coversDirectory = Path.Combine(rootPath, "covers");
        if (!Directory.Exists(coversDirectory)) return false;

        var coversRootWithSeparator = coversDirectory.EndsWith(Path.DirectorySeparatorChar)
            ? coversDirectory
            : coversDirectory + Path.DirectorySeparatorChar;

        foreach (var candidate in Directory.EnumerateFiles(coversDirectory, $"album-{albumId}.*"))
        {
            var resolved = Path.GetFullPath(candidate);
            if (!resolved.StartsWith(coversRootWithSeparator, StringComparison.OrdinalIgnoreCase)) continue;
            var mime = ImageContentType(Path.GetExtension(resolved));
            if (mime is null) continue;
            fullPath = resolved;
            contentType = mime;
            return true;
        }
        return false;
    }

    public string CreatePlaylistCoverUploadPath(int playlistId, string extension)
    {
        var coversDirectory = Path.Combine(rootPath, "covers");
        Directory.CreateDirectory(coversDirectory);
        var prefix = $"playlist-{playlistId}";
        foreach (var existing in Directory.EnumerateFiles(coversDirectory, $"{prefix}.*"))
            File.Delete(existing);
        return Path.Combine(coversDirectory, $"{prefix}{extension}");
    }

    public bool TryResolveArtistCoverPath(int artistId, out string fullPath, out string contentType)
    {
        fullPath = string.Empty;
        contentType = string.Empty;
        var coversDirectory = Path.Combine(rootPath, "covers");
        if (!Directory.Exists(coversDirectory)) return false;
        var coversRootWithSeparator = coversDirectory.EndsWith(Path.DirectorySeparatorChar) ? coversDirectory : coversDirectory + Path.DirectorySeparatorChar;
        var prefix = $"artist-{artistId}.";
        foreach (var candidate in Directory.EnumerateFiles(coversDirectory, $"artist-{artistId}.*"))
        {
            var resolved = Path.GetFullPath(candidate);
            if (!resolved.StartsWith(coversRootWithSeparator, StringComparison.OrdinalIgnoreCase)) continue;
            var mime = ImageContentType(Path.GetExtension(resolved));
            if (mime is null) continue;
            fullPath = resolved;
            contentType = mime;
            return true;
        }
        return false;
    }

    public bool TryResolvePlaylistCoverPath(int playlistId, out string fullPath, out string contentType)
    {
        fullPath = string.Empty;
        contentType = string.Empty;
        var coversDirectory = Path.Combine(rootPath, "covers");
        if (!Directory.Exists(coversDirectory)) return false;

        var coversRootWithSeparator = coversDirectory.EndsWith(Path.DirectorySeparatorChar)
            ? coversDirectory
            : coversDirectory + Path.DirectorySeparatorChar;
        var prefix = $"playlist-{playlistId}.";

        foreach (var candidate in Directory.EnumerateFiles(coversDirectory, $"playlist-{playlistId}.*"))
        {
            var resolved = Path.GetFullPath(candidate);
            if (!resolved.StartsWith(coversRootWithSeparator, StringComparison.OrdinalIgnoreCase)) continue;
            var mime = ImageContentType(Path.GetExtension(resolved));
            if (mime is null) continue;
            fullPath = resolved;
            contentType = mime;
            return true;
        }
        return false;
    }

    public bool TryResolveCoverPath(int songId, out string fullPath, out string contentType)
    {
        fullPath = string.Empty;
        contentType = string.Empty;
        var coversDirectory = Path.Combine(rootPath, "covers");
        if (!Directory.Exists(coversDirectory)) return false;

        var coversRootWithSeparator = coversDirectory.EndsWith(Path.DirectorySeparatorChar)
            ? coversDirectory
            : coversDirectory + Path.DirectorySeparatorChar;

        foreach (var candidate in Directory.EnumerateFiles(coversDirectory, $"{songId}.*"))
        {
            var resolved = Path.GetFullPath(candidate);
            if (!resolved.StartsWith(coversRootWithSeparator, StringComparison.OrdinalIgnoreCase)) continue;
            var mime = ImageContentType(Path.GetExtension(resolved));
            if (mime is null) continue;
            fullPath = resolved;
            contentType = mime;
            return true;
        }
        return false;
    }

    private static string? ImageContentType(string extension) => extension.ToLowerInvariant() switch
    {
        ".png" => "image/png",
        ".jpg" or ".jpeg" => "image/jpeg",
        ".webp" => "image/webp",
        ".gif" => "image/gif",
        _ => null,
    };

    public bool TryResolveUploadedPath(string? databasePath, out string fullPath)
    {
        fullPath = string.Empty;
        if (string.IsNullOrWhiteSpace(databasePath) || Path.IsPathRooted(databasePath))
            return false;

        var parts = databasePath.Replace('\\', '/').Split('/');
        if (parts.Length != 2 ||
            !string.Equals(parts[0], "uploads", StringComparison.Ordinal) ||
            string.IsNullOrWhiteSpace(parts[1]) ||
            !string.Equals(Path.GetFileName(parts[1]), parts[1], StringComparison.Ordinal) ||
            !string.Equals(Path.GetExtension(parts[1]), ".mp3", StringComparison.OrdinalIgnoreCase))
            return false;

        var candidate = Path.GetFullPath(Path.Combine(rootPath, parts[0], parts[1]));
        var rootWithSeparator = rootPath.EndsWith(Path.DirectorySeparatorChar)
            ? rootPath
            : rootPath + Path.DirectorySeparatorChar;
        if (!candidate.StartsWith(rootWithSeparator, StringComparison.OrdinalIgnoreCase))
            return false;

        fullPath = candidate;
        return true;
    }
}
