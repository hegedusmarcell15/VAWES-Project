using System;

namespace Vawes.Models;

public sealed class RecentlyPlayed
{
    public int Id { get; set; }

    public int UserId { get; set; }

    public int SongId { get; set; }

    public DateTime PlayedAt { get; set; } = DateTime.UtcNow;

    /// <summary>Seconds really heard; null for plays from before this was measured.</summary>
    public int? SecondsListened { get; set; }

    /// <summary>Cleared from the visible history, but still counted in the yearly summary.</summary>
    public bool IsHidden { get; set; }

    public User User { get; set; } = null!;

    public Song Song { get; set; } = null!;
}
