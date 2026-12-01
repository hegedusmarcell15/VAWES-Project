using System;

namespace Vawes.Models;

public sealed class RecentlyPlayed
{
    public int Id { get; set; }

    public int UserId { get; set; }

    public int SongId { get; set; }

    public DateTime PlayedAt { get; set; } = DateTime.UtcNow;

    public User User { get; set; } = null!;

    public Song Song { get; set; } = null!;
}
