using System;

namespace Vawes.Models;

public sealed class PlaylistCollaborator
{
    public int PlaylistId { get; set; }

    public int UserId { get; set; }

    public string Role { get; set; } = "contributor";

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Playlist Playlist { get; set; } = null!;

    public User User { get; set; } = null!;
}
