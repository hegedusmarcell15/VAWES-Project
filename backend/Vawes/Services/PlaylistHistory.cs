using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Vawes.Models;

namespace Vawes.Services;

/// <summary>Remembers how a playlist looked before each change of its songs, order or name.</summary>
public static class PlaylistHistory
{
    public const string Added = "added";
    public const string Removed = "removed";
    public const string Reordered = "reordered";
    public const string Renamed = "renamed";
    public const string Restored = "restored";

    /// <summary>Older changes than this many are dropped.</summary>
    public const int MaxPerPlaylist = 200;

    /// <summary>Dragging songs around for a while is one change, not twenty.</summary>
    public static readonly TimeSpan MergeWindow = TimeSpan.FromMinutes(5);

    public static List<int> Parse(string json) => JsonSerializer.Deserialize<List<int>>(json) ?? [];

    /// <summary>The playlist's saved songs in order.</summary>
    public static Task<List<int>> SongIdsAsync(VaweContext context, int playlistId, CancellationToken cancellationToken) =>
        context.PlaylistSongs.AsNoTracking()
            .Where(link => link.PlaylistId == playlistId)
            .OrderBy(link => link.Position).ThenBy(link => link.SongId)
            .Select(link => link.SongId)
            .ToListAsync(cancellationToken);

    /// <summary>
    /// Adds the change to the context without saving, so it is stored by the same SaveChanges as the
    /// change itself. Does nothing when songs, order and name all stay the same.
    /// </summary>
    public static async Task RecordAsync(
        VaweContext context,
        int playlistId,
        int userId,
        List<int> beforeSongs,
        string beforeName,
        List<int> afterSongs,
        string afterName,
        bool restored,
        CancellationToken cancellationToken)
    {
        var renamed = !string.Equals(beforeName, afterName, StringComparison.Ordinal);
        var moved = !beforeSongs.SequenceEqual(afterSongs);
        if (!renamed && !moved) return;

        var added = afterSongs.Except(beforeSongs).ToList();
        var removed = beforeSongs.Except(afterSongs).ToList();
        string action;
        if (restored) action = Restored;
        else if (added.Count > 0 && added.Count >= removed.Count) action = Added;
        else if (removed.Count > 0) action = Removed;
        else if (moved) action = Reordered;
        else action = Renamed;

        var now = DateTime.UtcNow;
        if (action == Reordered && !renamed)
        {
            var last = await context.PlaylistChanges
                .Where(change => change.PlaylistId == playlistId)
                .OrderByDescending(change => change.Id)
                .FirstOrDefaultAsync(cancellationToken);
            if (last is not null && last.Action == Reordered && last.UserId == userId && now - last.CreatedAt < MergeWindow)
            {
                last.CreatedAt = now; // Keeps the oldest before-state.
                return;
            }
        }

        var tooOld = await context.PlaylistChanges
            .Where(change => change.PlaylistId == playlistId)
            .OrderByDescending(change => change.Id)
            .Skip(MaxPerPlaylist - 1)
            .Take(50)
            .ToListAsync(cancellationToken);
        context.PlaylistChanges.RemoveRange(tooOld);

        context.PlaylistChanges.Add(new PlaylistChange
        {
            PlaylistId = playlistId,
            UserId = userId,
            Action = action,
            BeforeSongs = JsonSerializer.Serialize(beforeSongs),
            AddedSongs = JsonSerializer.Serialize(added),
            RemovedSongs = JsonSerializer.Serialize(removed),
            BeforeName = beforeName,
            AfterName = afterName,
            CreatedAt = now,
        });
    }
}
