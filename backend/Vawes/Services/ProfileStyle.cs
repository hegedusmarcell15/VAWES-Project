using System.Text.Json;

namespace Vawes.Services;

/// <summary>Cosmetic profile choices. Everything is validated against a whitelist.</summary>
public sealed class ProfileStyleDto
{
    public string AvatarShape { get; set; } = "circle";
    public string AvatarFrame { get; set; } = "none";
    public string NameEffect { get; set; } = "none";
    public string Accent { get; set; } = "violet";
    /// <summary>Owners can hide their tag if they want to.</summary>
    public bool ShowOwnerTag { get; set; } = true;
    /// <summary>The tags (ids from <see cref="ProfileTags"/>) chosen to show, at most three. Null = automatic.</summary>
    public List<string>? Tags { get; set; }
}

public static class ProfileStyleCatalog
{
    // Keep these ids in sync with src/profile/catalog.js (tests/profileCatalog.test.js checks it).
    private static readonly HashSet<string> AvatarShapes = new() { "circle", "squircle", "hexagon", "flower", "arch" };
    private static readonly HashSet<string> AvatarFrames = new() { "none", "vinyl", "waveform", "tide", "lumen", "glass" };
    private static readonly HashSet<string> NameEffects = new() { "none", "gradient", "gold", "silver", "neon", "wave" };
    private static readonly HashSet<string> Accents = new()
        { "violet", "blue", "cyan", "green", "gold", "orange", "red", "pink" };

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private static string Pick(string? value, HashSet<string> allowed, string fallback) =>
        value is not null && allowed.Contains(value) ? value : fallback;

    /// <summary>Keeps the choices that still exist; unknown or removed ones go back to the default.</summary>
    public static ProfileStyleDto Sanitize(ProfileStyleDto? input) => new()
    {
        AvatarShape = Pick(input?.AvatarShape, AvatarShapes, "circle"),
        AvatarFrame = Pick(input?.AvatarFrame, AvatarFrames, "none"),
        NameEffect = Pick(input?.NameEffect, NameEffects, "none"),
        Accent = Pick(input?.Accent, Accents, "violet"),
        ShowOwnerTag = input?.ShowOwnerTag ?? true,
        Tags = ProfileTags.SanitizeShown(input?.Tags),
    };

    public static string Serialize(ProfileStyleDto style) => JsonSerializer.Serialize(style, Json);

    /// <summary>Reads the stored JSON; bad or missing data falls back to defaults.</summary>
    public static ProfileStyleDto Read(string? stored)
    {
        ProfileStyleDto? parsed = null;
        if (!string.IsNullOrWhiteSpace(stored))
        {
            try { parsed = JsonSerializer.Deserialize<ProfileStyleDto>(stored, Json); }
            catch (JsonException) { /* fall through to defaults */ }
        }
        return Sanitize(parsed);
    }
}
