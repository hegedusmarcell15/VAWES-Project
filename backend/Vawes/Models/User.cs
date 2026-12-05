using System;
using System.Collections.Generic;

namespace Vawes.Models;

public partial class User
{
    public int Id { get; set; }

    public string Username { get; set; } = null!;

    public string Email { get; set; } = null!;

    public string PasswordHash { get; set; } = null!;

    public bool IsAdmin { get; set; }

    public bool IsOwner { get; set; }

    public string? ProfileStyle { get; set; }

    /// <summary>Profile tags given out by the owner or an admin, comma-separated (see Services/ProfileTags).</summary>
    public string? GivenTags { get; set; }

    /// <summary>Songs played, ever. Unlike the play history, clearing the history never lowers it.</summary>
    public int PlayCount { get; set; }

    /// <summary>Newest app version whose "What's new" log this user has dismissed.</summary>
    public string? LastSeenVersion { get; set; }

    /// <summary>Whether others can see what this user is playing and listen along.</summary>
    public bool ShareListening { get; set; } = true;

    public string? AvatarUrl { get; set; }

    public string? CoverUrl { get; set; }

    public string? Bio { get; set; }

    public DateTime CreatedAt { get; set; }

    /// <summary>Whether the owner typed the emailed code. Unconfirmed accounts can't sign in and are swept after 24 hours.</summary>
    public bool EmailConfirmed { get; set; }

    /// <summary>Hash of the current 6-digit confirmation code (see Services/ConfirmationCodes).</summary>
    public string? ConfirmCodeHash { get; set; }

    public DateTime? ConfirmCodeExpiresAt { get; set; }

    public DateTime? ConfirmCodeSentAt { get; set; }

    public int ConfirmAttempts { get; set; }

    /// <summary>Codes emailed to this account so far; capped so nobody can flood an inbox.</summary>
    public int ConfirmCodesSent { get; set; }

    public DateTime? LastLoginAt { get; set; }

    public virtual ICollection<Playlist> Playlists { get; set; } = new List<Playlist>();

    public virtual ICollection<Song> Songs { get; set; } = new List<Song>();
}
