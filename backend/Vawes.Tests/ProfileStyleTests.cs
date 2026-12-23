using Vawes.Services;
using Xunit;

namespace Vawes.Tests;

public class ProfileStyleTests
{
    [Fact]
    public void KeptOptionsAreAccepted()
    {
        var style = ProfileStyleCatalog.Sanitize(new ProfileStyleDto { AvatarShape = "hexagon", AvatarFrame = "vinyl", NameEffect = "gold", Accent = "cyan" });
        Assert.Equal("hexagon", style.AvatarShape);
        Assert.Equal("vinyl", style.AvatarFrame);
        Assert.Equal("gold", style.NameEffect);
        Assert.Equal("cyan", style.Accent);
    }

    [Fact]
    public void SavedStylesWithRemovedOptionsFallBackToTheDefaults()
    {
        var style = ProfileStyleCatalog.Read("{\"avatarShape\":\"star\",\"avatarFrame\":\"owner-corona\",\"aura\":\"nebula\",\"bannerEffect\":\"rain\",\"nameEffect\":\"glitch\",\"accent\":\"pink\"}");
        Assert.Equal("circle", style.AvatarShape);
        Assert.Equal("none", style.AvatarFrame);
        Assert.Equal("none", style.NameEffect);
        Assert.Equal("pink", style.Accent);
    }

    [Fact]
    public void SavedStyleNoLongerWritesRemovedKeys()
    {
        var json = ProfileStyleCatalog.Serialize(ProfileStyleCatalog.Read("{\"aura\":\"glow\",\"backdrop\":\"mesh\"}"));
        Assert.DoesNotContain("aura", json);
        Assert.DoesNotContain("backdrop", json);
    }

    [Fact]
    public void BrokenStoredStyleFallsBackToTheDefaults()
    {
        Assert.Equal("violet", ProfileStyleCatalog.Read("{not json").Accent);
        Assert.Equal("violet", ProfileStyleCatalog.Read(null).Accent);
    }

    [Fact]
    public void StyleTagsAreSanitized()
    {
        var style = ProfileStyleCatalog.Sanitize(new ProfileStyleDto { Tags = ["vip", "x", "vip"] });
        Assert.Equal(["vip"], style.Tags!);
    }

    [Fact]
    public void OldStylesHaveAutomaticTags()
    {
        var style = ProfileStyleCatalog.Read("{\"accent\":\"blue\"}");
        Assert.Null(style.Tags);
        Assert.Null(ProfileStyleCatalog.Read(ProfileStyleCatalog.Serialize(style)).Tags);

        var picked = ProfileStyleCatalog.Sanitize(new ProfileStyleDto { Tags = ["curator", "vip"] });
        Assert.Equal(["curator", "vip"], ProfileStyleCatalog.Read(ProfileStyleCatalog.Serialize(picked)).Tags!);
    }
}
