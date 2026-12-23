using System;

namespace Vawes.Models;

/// <summary>One step in a playlist's history. Song lists are JSON arrays of numeric song ids.</summary>
public sealed class PlaylistChange
{
    public int Id { get; set; }

    public int PlaylistId { get; set; }

    /// <summary>Who made the change; null once that account is deleted.</summary>
    public int? UserId { get; set; }

    public string Action { get; set; } = null!;

    /// <summary>Every song, in order, before the change. Restoring puts this back.</summary>
    public string BeforeSongs { get; set; } = "[]";

    public string AddedSongs { get; set; } = "[]";

    public string RemovedSongs { get; set; } = "[]";

    public string BeforeName { get; set; } = null!;

    public string AfterName { get; set; } = null!;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Playlist Playlist { get; set; } = null!;

    public User? User { get; set; }
}
