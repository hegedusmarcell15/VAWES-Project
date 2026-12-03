using Vawes.Services;

namespace Vawes.Tests;

public sealed class ArtworkTextTests
{
    [Theory]
    [InlineData("Beton.Hofi, ANUBII$", "Beton.Hofi")]
    [InlineData("Dzsúdló & DESH", "Dzsúdló")]
    [InlineData("KHAARO feat. Beton.Hofi", "KHAARO")]
    [InlineData("Charli XCX", "Charli XCX")]
    [InlineData("T-Pain", "T-Pain")]
    public void PrimaryArtist_StripsFeaturedCredits(string input, string expected)
    {
        Assert.Equal(expected, ArtworkText.PrimaryArtist(input));
    }

    [Theory]
    [InlineData("Dzsúdló", "dzsudlo")]
    [InlineData("  INDIÁN  ", "indian")]
    [InlineData("Beton.Hofi", "beton hofi")]
    [InlineData(null, "")]
    public void Normalize_FoldsAccentsAndPunctuation(string? input, string expected)
    {
        Assert.Equal(expected, ArtworkText.Normalize(input));
    }

    [Theory]
    [InlineData("díva", "Díva")]
    [InlineData("INDIÁN", "Indian (feat. Beton.Hofi)")]
    [InlineData("TANDEM", "Tandem")]
    public void SameTitle_MatchesDiacriticsAndSuffixes(string left, string right)
    {
        Assert.True(ArtworkText.SameTitle(left, right));
    }

    [Fact]
    public void SameTitle_RejectsDifferentTracks()
    {
        Assert.False(ArtworkText.SameTitle("INDIÁN", "OFFWHITE"));
    }

    [Theory]
    [InlineData("Dzsúdló, DESH", "Dzsúdló")]
    [InlineData("KHAARO feat. Beton.Hofi", "KHAARO Bu$t Aard")]
    public void SameArtist_MatchesFeaturedArtistLists(string query, string candidate)
    {
        Assert.True(ArtworkText.SameArtist(query, candidate));
    }

    [Fact]
    public void SameArtist_RejectsUnrelatedArtist()
    {
        Assert.False(ArtworkText.SameArtist("Beton.Hofi", "Azahriah"));
    }

    [Fact]
    public void Similarity_PrefersNearMatches()
    {
        Assert.True(ArtworkText.Similarity("nincsen gang", "nincsen gang") > 0.99);
        Assert.True(ArtworkText.Similarity("nincsen gang", "nincsen gong") > 0.85);
        Assert.True(ArtworkText.Similarity("nincsen gang", "offwhite") < 0.4);
    }
}
