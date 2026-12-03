using System.Text.Json;

namespace Vawes.Services;

/// <summary>Cosmetic profile choices. Everything is validated against a whitelist.</summary>
public sealed class ProfileStyleDto
{
    public string AvatarShape { get; set; } = "circle";
    public string AvatarFrame { get; set; } = "none";
    public string AvatarGear { get; set; } = "none";
    public string Backdrop { get; set; } = "none";
    public string BannerFrame { get; set; } = "none";
    public string BannerEffect { get; set; } = "none";
    public string NameEffect { get; set; } = "none";
    public string Accent { get; set; } = "violet";
    /// <summary>Owners can hide their animated tag if they want to.</summary>
    public bool ShowOwnerTag { get; set; } = true;
}

public static class ProfileStyleCatalog
{
    // Keep these ids in sync with src/profileStyle.js. Ids starting with "owner-" are owner-only.
    private static readonly HashSet<string> AvatarShapes = new()
        { "circle", "squircle", "hexagon", "diamond", "star", "blob" };
    private static readonly HashSet<string> AvatarFrames = new()
        { "none", "fire", "sakura", "cyber", "frost", "galaxy", "storm", "hearts", "gilded", "owner-inferno", "owner-royal" };
    private static readonly HashSet<string> AvatarGears = new()
        { "none", "halo", "ears", "headphones", "horns", "party", "wings", "flowers", "owner-crown", "owner-wings" };
    private static readonly HashSet<string> BannerFrames = new()
        { "none", "glow", "aurora", "neon", "gold", "rainbow", "hazard", "double", "corners", "sunset", "ice", "film", "ants", "pixel", "owner-royal", "owner-inferno" };
    private static readonly HashSet<string> BannerEffects = new()
        { "none", "aurora", "sparkle", "scanlines", "vignette", "rain", "snow", "waves", "grid", "grain", "halftone",
          "stars", "fireflies", "petals", "lightning", "holo", "bokeh", "embers", "clouds", "owner-supernova" };
    private static readonly HashSet<string> NameEffects = new()
        { "none", "gradient", "glow", "shimmer", "outline", "retro3d", "glitch", "typewriter", "wave", "rainbow", "chrome", "flicker", "serif", "script", "owner-flame" };
    private static readonly HashSet<string> Accents = new()
        { "violet", "cyan", "pink", "orange", "green", "red", "gold", "white" };
    private static readonly HashSet<string> Backdrops = new()
        { "none", "dots", "grid", "stripes", "plasma", "confetti" };

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private static string Pick(string? value, HashSet<string> allowed, string fallback, bool isOwner)
    {
        if (value is null || !allowed.Contains(value)) return fallback;
        if (value.StartsWith("owner-", StringComparison.Ordinal) && !isOwner) return fallback;
        return value;
    }

    public static ProfileStyleDto Sanitize(ProfileStyleDto? input, bool isOwner) => new()
    {
        AvatarShape = Pick(input?.AvatarShape, AvatarShapes, "circle", isOwner),
        AvatarFrame = Pick(input?.AvatarFrame, AvatarFrames, "none", isOwner),
        AvatarGear = Pick(input?.AvatarGear, AvatarGears, "none", isOwner),
        Backdrop = Pick(input?.Backdrop, Backdrops, "none", isOwner),
        BannerFrame = Pick(input?.BannerFrame, BannerFrames, "none", isOwner),
        BannerEffect = Pick(input?.BannerEffect, BannerEffects, "none", isOwner),
        NameEffect = Pick(input?.NameEffect, NameEffects, "none", isOwner),
        Accent = Pick(input?.Accent, Accents, "violet", isOwner),
        ShowOwnerTag = input?.ShowOwnerTag ?? true,
    };

    public static string Serialize(ProfileStyleDto style) => JsonSerializer.Serialize(style, Json);

    /// <summary>Reads the stored JSON; bad or missing data falls back to defaults. Re-validates owner-only ids.</summary>
    public static ProfileStyleDto Read(string? stored, bool isOwner)
    {
        ProfileStyleDto? parsed = null;
        if (!string.IsNullOrWhiteSpace(stored))
        {
            try { parsed = JsonSerializer.Deserialize<ProfileStyleDto>(stored, Json); }
            catch (JsonException) { /* fall through to defaults */ }
        }
        return Sanitize(parsed, isOwner);
    }
}
