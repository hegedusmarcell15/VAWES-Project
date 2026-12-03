using Vawes.Services;
using Xunit;

namespace Vawes.Tests;

public class ProfileTagsTests
{
    private static readonly DateTime Now = new(2026, 12, 4, 12, 0, 0, DateTimeKind.Utc);

    private static ProfileTags.Facts Nothing() => new(
        IsOwner: false, IsAdmin: false, Given: [], EarlierAccounts: 500, CreatedAt: Now,
        Followers: 0, PublicPlaylists: 0, Plays: 0);

    [Theory]
    [InlineData("early", true)]
    [InlineData("early", false)]
    [InlineData("veteran", true)]
    [InlineData("veteran", false)]
    [InlineData("rising", true)]
    [InlineData("rising", false)]
    [InlineData("curator", true)]
    [InlineData("curator", false)]
    [InlineData("repeat", true)]
    [InlineData("repeat", false)]
    public void EarnedTagsStartExactlyAtTheirThresholds(string tag, bool atThreshold)
    {
        var step = atThreshold ? 0 : 1;
        var facts = tag switch
        {
            "early" => Nothing() with { EarlierAccounts = 99 + step },
            "veteran" => Nothing() with { CreatedAt = Now.AddDays(-365 + step) },
            "rising" => Nothing() with { Followers = 25 - step },
            "curator" => Nothing() with { PublicPlaylists = 5 - step },
            _ => Nothing() with { Plays = 1000 - step },
        };

        var tags = ProfileTags.For(facts, Now);

        Assert.Equal(atThreshold, tags.Contains(tag));
    }

    [Fact]
    public void EveryTagComesBackInRankOrder()
    {
        var facts = new ProfileTags.Facts(
            IsOwner: true, IsAdmin: true, Given: ["beta", "supporter", "vip", "artist"], EarlierAccounts: 0,
            CreatedAt: Now.AddYears(-2), Followers: 100, PublicPlaylists: 10, Plays: 5000);

        Assert.Equal(ProfileTags.All, ProfileTags.For(facts, Now));
    }

    [Fact]
    public void NoFactsMeansNoTags()
    {
        Assert.Empty(ProfileTags.For(Nothing(), Now));
    }

    [Fact]
    public void ParseGivenKeepsOnlyGivenIdsInRankOrder()
    {
        Assert.Equal(["vip", "beta"], ProfileTags.ParseGiven("beta,vip,owner,zzz,vip"));
        Assert.Empty(ProfileTags.ParseGiven(null));
    }

    [Fact]
    public void SerializeGivenIsNullWhenEmpty()
    {
        Assert.Null(ProfileTags.SerializeGiven([]));
        Assert.Equal("vip,beta", ProfileTags.SerializeGiven(["beta", "vip"]));
    }

    [Fact]
    public void SanitizeShownKeepsThreeKnownUniqueIds()
    {
        Assert.Null(ProfileTags.SanitizeShown(null));
        Assert.Equal([], ProfileTags.SanitizeShown([])!);
        Assert.Equal(["vip", "early", "curator"], ProfileTags.SanitizeShown(["vip", "vip", "nope", "early", "curator", "repeat"])!);
    }
}
