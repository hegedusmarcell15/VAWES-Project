using System;

namespace Vawes.Models;

/// <summary>A user's listening choices (blocked songs, trims...), kept as the JSON object the app sent.</summary>
public sealed class ListeningPrefs
{
    public int UserId { get; set; }

    public string Prefs { get; set; } = "{}";

    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public User User { get; set; } = null!;
}
