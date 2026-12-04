using System.Text.Json;
using System.Text.Json.Serialization;

namespace Vawes.Services;

/// <summary>Cosmetic profile choices. Everything is validated against a whitelist.</summary>
public sealed class ProfileStyleDto
{
    public string AvatarShape { get; set; } = "circle";
    public string AvatarFrame { get; set; } = "none";
    public string Aura { get; set; } = "none";
    /// <summary>Something worn on the avatar, on top of any frame and aura (cat ears, ...).</summary>
    public string AvatarExtra { get; set; } = "none";
    public string Backdrop { get; set; } = "none";
    public string BannerFrame { get; set; } = "none";
    public string BannerEffect { get; set; } = "none";
    public string NameEffect { get; set; } = "none";
    public string Accent { get; set; } = "violet";
    /// <summary>Owners can hide their animated tag if they want to.</summary>
    public bool ShowOwnerTag { get; set; } = true;
    /// <summary>The tags (ids from <see cref="ProfileTags"/>) chosen to show, at most three. Null = automatic.</summary>
    public List<string>? Tags { get; set; }

    /// <summary>Old name of <see cref="Aura"/> (accessories before 1.3). Read only; never written back.</summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public string? AvatarGear { get; set; }
}

public static class ProfileStyleCatalog
{
    // Keep these ids in sync with src/profile/catalog.js (tests/profileCatalog.test.js checks it).
    // Ids starting with "owner-" are owner-only.
    private static readonly HashSet<string> AvatarShapes = new()
        { "circle", "squircle", "tile", "hexagon", "octagon", "pentagon", "diamond", "shield", "star", "burst", "scallop",
          "blob", "drop", "leaf", "arch", "triangle" };
    private static readonly HashSet<string> AvatarFrames = new()
        { "none", "prism", "vinyl", "pulse", "aurora", "chrome", "lumen", "goldleaf", "frost", "neon", "plasma",
          "duotone", "starlight", "ember", "hud", "silk", "facet", "heartbeat", "waveform", "owner-sovereign", "owner-corona" };
    private static readonly HashSet<string> Auras = new()
        { "none", "nebula", "orbit", "glow", "halo", "rays", "ripple", "vortex", "chroma", "backlight", "smoke",
          "bokeh", "field", "fireflies", "dust", "soundstage", "rain", "constellation", "owner-seraph", "owner-crownlight" };
    private static readonly HashSet<string> AvatarExtras = new()
        { "none", "cat-ears", "headphones", "santa-hat", "bunny-ears", "angel-halo", "devil-horns" };
    private static readonly HashSet<string> BannerFrames = new()
        { "none", "glass", "glow", "neon", "chrome", "gold", "prism", "lightrun", "ribbon", "holo", "velvet", "corners",
          "double", "deco", "blueprint", "film", "marquee", "dashflow", "pixel", "sunset", "frost", "spectrum", "waveform",
          "circuit", "owner-regal", "owner-solar" };
    private static readonly HashSet<string> BannerEffects = new()
        { "none", "aurora", "horizon", "equalizer", "particles", "warp", "tunnel", "waves", "synthwave", "lightning",
          "halftone", "starfield", "meteors", "bokeh", "fireflies", "embers", "glitter", "rain", "snow", "caustics",
          "lava", "clouds", "smoke", "silk", "holo", "lightleaks", "spotlight", "grain", "crt", "owner-supernova" };
    private static readonly HashSet<string> NameEffects = new()
        { "none", "foil", "chrome", "gold", "gradient", "aurora", "glow", "neon", "spectrum", "wave", "echo", "glitch",
          "glint", "outline", "extrude", "engraved", "frosted", "hologram", "editorial", "signature", "ink", "split",
          "pixel", "typewriter", "owner-molten" };
    private static readonly HashSet<string> Accents = new()
        { "violet", "indigo", "blue", "cyan", "teal", "mint", "green", "lime", "gold", "amber", "orange", "coral",
          "red", "crimson", "rose", "pink", "lavender", "white" };
    private static readonly HashSet<string> Backdrops = new()
        { "none", "mesh", "silk", "plasma", "waves", "equalizer", "stars", "sparks", "rays", "shards", "topo", "dotmatrix",
          "blueprint", "pinstripe", "halftone", "grain" };

    /// <summary>Ids from before the 1.3 rework, mapped to their replacements. Unlisted ids kept their name.</summary>
    private static readonly Dictionary<string, Dictionary<string, string>> Legacy = new()
    {
        ["avatarFrame"] = new()
        {
            ["fire"] = "ember", ["sakura"] = "silk", ["cyber"] = "hud", ["frost"] = "frost", ["galaxy"] = "starlight", ["storm"] = "plasma", ["hearts"] = "heartbeat", ["gilded"] = "goldleaf", ["owner-inferno"] = "owner-corona", ["owner-royal"] = "owner-sovereign",
        },
        ["aura"] = new()
        {
            ["halo"] = "halo", ["ears"] = "glow", ["headphones"] = "soundstage", ["horns"] = "backlight", ["party"] = "dust", ["wings"] = "rays", ["flowers"] = "fireflies", ["owner-crown"] = "owner-crownlight", ["owner-wings"] = "owner-seraph",
        },
        ["bannerFrame"] = new()
        {
            ["aurora"] = "ribbon", ["rainbow"] = "prism", ["hazard"] = "marquee", ["ants"] = "dashflow", ["ice"] = "frost", ["owner-royal"] = "owner-regal", ["owner-inferno"] = "owner-solar",
        },
        ["bannerEffect"] = new()
        {
            ["sparkle"] = "glitter", ["scanlines"] = "crt", ["vignette"] = "spotlight", ["grid"] = "synthwave", ["petals"] = "silk", ["stars"] = "starfield",
        },
        ["nameEffect"] = new()
        {
            ["shimmer"] = "glint", ["retro3d"] = "extrude", ["rainbow"] = "spectrum", ["flicker"] = "neon", ["serif"] = "editorial", ["script"] = "signature", ["owner-flame"] = "owner-molten",
        },
        ["backdrop"] = new()
        {
            ["dots"] = "dotmatrix", ["grid"] = "blueprint", ["stripes"] = "pinstripe", ["confetti"] = "sparks",
        },
    };

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private static string? CarryOver(string group, string? value) =>
        value is not null && Legacy.TryGetValue(group, out var map) && map.TryGetValue(value, out var replacement) ? replacement : value;

    private static string Pick(string group, string? value, HashSet<string> allowed, string fallback, bool isOwner)
    {
        value = CarryOver(group, value);
        if (value is null || !allowed.Contains(value)) return fallback;
        if (value.StartsWith("owner-", StringComparison.Ordinal) && !isOwner) return fallback;
        return value;
    }

    public static ProfileStyleDto Sanitize(ProfileStyleDto? input, bool isOwner) => new()
    {
        AvatarShape = Pick("avatarShape", input?.AvatarShape, AvatarShapes, "circle", isOwner),
        AvatarFrame = Pick("avatarFrame", input?.AvatarFrame, AvatarFrames, "none", isOwner),
        Aura = Pick("aura", input?.AvatarGear is { } gear && (input.Aura is null or "none") ? gear : input?.Aura, Auras, "none", isOwner),
        AvatarExtra = Pick("avatarExtra", input?.AvatarExtra, AvatarExtras, "none", isOwner),
        Backdrop = Pick("backdrop", input?.Backdrop, Backdrops, "none", isOwner),
        BannerFrame = Pick("bannerFrame", input?.BannerFrame, BannerFrames, "none", isOwner),
        BannerEffect = Pick("bannerEffect", input?.BannerEffect, BannerEffects, "none", isOwner),
        NameEffect = Pick("nameEffect", input?.NameEffect, NameEffects, "none", isOwner),
        Accent = Pick("accent", input?.Accent, Accents, "violet", isOwner),
        ShowOwnerTag = input?.ShowOwnerTag ?? true,
        Tags = ProfileTags.SanitizeShown(input?.Tags),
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
