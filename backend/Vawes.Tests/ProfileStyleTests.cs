using Vawes.Services;
using Xunit;

namespace Vawes.Tests;

public class ProfileStyleTests
{
    [Fact]
    public void OldAccessoryIsCarriedOverIntoTheAuraField()
    {
        var style = ProfileStyleCatalog.Read("{\"avatarGear\":\"horns\"}", isOwner: false);
        Assert.Equal("backlight", style.Aura);
    }

    [Fact]
    public void OldOwnerFrameMapsToItsReplacementForTheOwner()
    {
        Assert.Equal("owner-sovereign", ProfileStyleCatalog.Read("{\"avatarFrame\":\"owner-royal\"}", isOwner: true).AvatarFrame);
    }

    [Fact]
    public void OldOwnerFrameIsDroppedForEveryoneElse()
    {
        Assert.Equal("none", ProfileStyleCatalog.Read("{\"avatarFrame\":\"owner-royal\"}", isOwner: false).AvatarFrame);
    }

    [Fact]
    public void SavedStyleNoLongerWritesTheOldAccessoryKey()
    {
        var json = ProfileStyleCatalog.Serialize(ProfileStyleCatalog.Read("{\"avatarGear\":\"ears\"}", isOwner: false));
        Assert.DoesNotContain("avatarGear", json);
        Assert.Contains("\"aura\":\"glow\"", json);
    }

    [Fact]
    public void NewOptionsAreAccepted()
    {
        var style = ProfileStyleCatalog.Sanitize(new ProfileStyleDto { Aura = "nebula", BannerEffect = "horizon", Accent = "teal", AvatarShape = "burst" }, isOwner: false);
        Assert.Equal("nebula", style.Aura);
        Assert.Equal("horizon", style.BannerEffect);
        Assert.Equal("teal", style.Accent);
        Assert.Equal("burst", style.AvatarShape);
    }

    [Fact]
    public void StyleTagsAreSanitized()
    {
        var style = ProfileStyleCatalog.Sanitize(new ProfileStyleDto { Tags = ["vip", "x", "vip"] }, isOwner: false);
        Assert.Equal(["vip"], style.Tags!);
    }

    [Fact]
    public void OldStylesHaveAutomaticTags()
    {
        var style = ProfileStyleCatalog.Read("{\"accent\":\"teal\"}", isOwner: false);
        Assert.Null(style.Tags);
        Assert.Null(ProfileStyleCatalog.Read(ProfileStyleCatalog.Serialize(style), isOwner: false).Tags);

        var picked = ProfileStyleCatalog.Sanitize(new ProfileStyleDto { Tags = ["curator", "vip"] }, isOwner: false);
        Assert.Equal(["curator", "vip"], ProfileStyleCatalog.Read(ProfileStyleCatalog.Serialize(picked), isOwner: false).Tags!);
    }

    [Fact]
    public void CatEarsAreKeptAndUnknownExtrasAreDropped()
    {
        foreach (var id in new[] { "headphones", "santa-hat", "bunny-ears", "angel-halo", "devil-horns" })
            Assert.Equal(id, ProfileStyleCatalog.Sanitize(new ProfileStyleDto { AvatarExtra = id }, isOwner: false).AvatarExtra);
        Assert.Equal("cat-ears", ProfileStyleCatalog.Sanitize(new ProfileStyleDto { AvatarExtra = "cat-ears" }, isOwner: false).AvatarExtra);
        Assert.Equal("none", ProfileStyleCatalog.Sanitize(new ProfileStyleDto { AvatarExtra = "unicorn-horn" }, isOwner: false).AvatarExtra);
        Assert.Equal("none", ProfileStyleCatalog.Read("{\"aura\":\"glow\"}", isOwner: false).AvatarExtra);
    }
}
