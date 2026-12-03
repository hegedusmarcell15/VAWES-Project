using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Vawes.Models;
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

    private static async Task<(HttpClient Client, int Id)> SignIn(VawesApplicationFactory factory, string name)
    {
        var client = factory.CreateClient();
        var registered = await client.PostAsJsonAsync("/api/auth/register", new { username = name, email = $"{name}@example.com", password = "StrongPass123" });
        Assert.Equal(HttpStatusCode.Created, registered.StatusCode);
        var login = await client.PostAsJsonAsync("/api/auth/login", new { identifier = name, password = "StrongPass123", rememberMe = false });
        client.DefaultRequestHeaders.Add("Cookie", login.Headers.GetValues("Set-Cookie").First().Split(';')[0]);
        var me = await client.GetFromJsonAsync<JsonElement>("/api/auth/me");
        return (client, me.GetProperty("user").GetProperty("id").GetInt32());
    }

    private static async Task<int> SeedSong(VawesApplicationFactory factory)
    {
        using var scope = factory.Services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<VaweContext>();
        var song = new Song
        {
            Title = "Loop",
            Artist = new Artist { Name = "Looper", CreatedAt = DateTime.UtcNow },
            DurationSec = 42,
            FilePath = "uploads/loop.mp3",
            UploadedAt = DateTime.UtcNow,
        };
        context.Songs.Add(song);
        await context.SaveChangesAsync();
        return song.Id;
    }

    private static async Task<T> WithContext<T>(VawesApplicationFactory factory, Func<VaweContext, Task<T>> work)
    {
        using var scope = factory.Services.CreateScope();
        return await work(scope.ServiceProvider.GetRequiredService<VaweContext>());
    }

    [Fact]
    public async Task RecordingAPlayAddsToTheLastingCount()
    {
        using var factory = new VawesApplicationFactory();
        var (client, userId) = await SignIn(factory, "looper");
        var songId = await SeedSong(factory);

        var played = await client.PostAsync($"/api/playback/{songId}/play", null);
        Assert.Equal(HttpStatusCode.OK, played.StatusCode);
        Assert.Equal(1, await WithContext(factory, async c => (await c.Users.AsNoTracking().SingleAsync(u => u.Id == userId)).PlayCount));

        // The same song again within five minutes is not a new play.
        await client.PostAsync($"/api/playback/{songId}/play", null);
        Assert.Equal(1, await WithContext(factory, async c => (await c.Users.AsNoTracking().SingleAsync(u => u.Id == userId)).PlayCount));

        // Clearing the history removes the rows but never the count.
        await WithContext(factory, async c =>
        {
            c.RecentlyPlayed.RemoveRange(c.RecentlyPlayed.Where(r => r.UserId == userId));
            return await c.SaveChangesAsync();
        });
        Assert.Equal(1, await WithContext(factory, async c => (await c.Users.AsNoTracking().SingleAsync(u => u.Id == userId)).PlayCount));
    }

    [Fact]
    public async Task ProfileListsTagsInRankOrder()
    {
        using var factory = new VawesApplicationFactory();
        var userId = await WithContext(factory, async c =>
        {
            var user = new User
            {
                Username = "tagged",
                Email = "tagged@example.com",
                PasswordHash = "x",
                IsAdmin = true,
                GivenTags = "beta,vip",
                PlayCount = 1000,
                CreatedAt = DateTime.UtcNow,
            };
            c.Users.Add(user);
            await c.SaveChangesAsync();
            return user.Id;
        });

        var profile = await factory.CreateClient().GetFromJsonAsync<JsonElement>($"/api/profiles/{userId}");

        var tags = profile.GetProperty("tags").EnumerateArray().Select(tag => tag.GetString()).ToArray();
        Assert.Equal(["admin", "vip", "beta", "early", "repeat"], tags);
    }
}
