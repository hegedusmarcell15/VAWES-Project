using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Vawes.Models;

namespace Vawes.Tests;

public sealed class PlaybackTests
{
    private static async Task<JsonElement> Play(HttpClient client, string songId)
    {
        var response = await client.PostAsync($"/api/playback/{songId}/play", null);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>();
    }

    private static async Task<int> RecentCount(HttpClient client, string path = "/api/playback/recent") =>
        (await client.GetFromJsonAsync<JsonElement>(path)).GetProperty("total").GetInt32();

    private static Task<int> AddPlay(VawesApplicationFactory factory, int userId, int songId, DateTime playedAt, int? seconds) =>
        TestData.WithContext(factory, async context =>
        {
            var play = new RecentlyPlayed { UserId = userId, SongId = songId, PlayedAt = playedAt, SecondsListened = seconds };
            context.RecentlyPlayed.Add(play);
            await context.SaveChangesAsync();
            return play.Id;
        });

    private static Task<int?> SecondsOf(VawesApplicationFactory factory, int playId) =>
        TestData.WithContext(factory, async context =>
            (await context.RecentlyPlayed.AsNoTracking().SingleAsync(play => play.Id == playId)).SecondsListened);

    [Fact]
    public async Task TheSameSongWithinFiveMinutesKeepsItsPlayId()
    {
        using var factory = new VawesApplicationFactory();
        var (client, _) = await TestData.SignIn(factory, "anna");
        await TestData.SeedSong(factory, "loop");
        await TestData.SeedSong(factory, "other");

        var first = await Play(client, "loop");
        var again = await Play(client, "loop");
        var other = await Play(client, "other");

        Assert.True(first.GetProperty("recorded").GetBoolean());
        Assert.False(again.GetProperty("recorded").GetBoolean());
        Assert.Equal(first.GetProperty("playId").GetInt32(), again.GetProperty("playId").GetInt32());
        Assert.NotEqual(first.GetProperty("playId").GetInt32(), other.GetProperty("playId").GetInt32());
    }

    [Fact]
    public async Task ListenedAddsClampedSecondsToOwnPlaysOnly()
    {
        using var factory = new VawesApplicationFactory();
        var (anna, _) = await TestData.SignIn(factory, "anna");
        var (bence, _) = await TestData.SignIn(factory, "bence");
        await TestData.SeedSong(factory, "loop");
        var playId = (await Play(anna, "loop")).GetProperty("playId").GetInt32();
        var path = $"/api/playback/plays/{playId}/listened";

        Assert.Equal(HttpStatusCode.NoContent, (await anna.PostAsJsonAsync(path, new { seconds = 30 })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await anna.PostAsJsonAsync(path, new { seconds = 12 })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await anna.PostAsJsonAsync(path, new { seconds = -500 })).StatusCode);
        Assert.Equal(42, await SecondsOf(factory, playId));

        Assert.Equal(HttpStatusCode.NotFound, (await bence.PostAsJsonAsync(path, new { seconds = 30 })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.CreateClient().PostAsJsonAsync(path, new { seconds = 30 })).StatusCode);
        Assert.Equal(42, await SecondsOf(factory, playId));

        await anna.PostAsJsonAsync(path, new { seconds = 999999 });
        Assert.Equal(3642, await SecondsOf(factory, playId));
        for (var i = 0; i < 5; i++) await anna.PostAsJsonAsync(path, new { seconds = 3600 });
        Assert.Equal(4 * 3600, await SecondsOf(factory, playId));
    }

    [Fact]
    public async Task ClearingTheHistoryHidesPlaysButKeepsThemForWrapped()
    {
        using var factory = new VawesApplicationFactory();
        var (client, _) = await TestData.SignIn(factory, "anna");
        await TestData.SeedSong(factory, "loop");
        var playId = (await Play(client, "loop")).GetProperty("playId").GetInt32();
        var year = DateTime.UtcNow.Year;
        Assert.Equal(1, await RecentCount(client));

        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync("/api/playback/recent")).StatusCode);

        Assert.Equal(0, await RecentCount(client));
        var wrapped = await client.GetFromJsonAsync<JsonElement>($"/api/playback/wrapped/{year}");
        Assert.Equal(1, wrapped.GetProperty("playCount").GetInt32());

        // Playing it again shows it again, even inside the five minute window.
        Assert.Equal(playId, (await Play(client, "loop")).GetProperty("playId").GetInt32());
        Assert.Equal(1, await RecentCount(client));
    }

    [Fact]
    public async Task DeletingWrappedRemovesOnlyTheCallersPlays()
    {
        using var factory = new VawesApplicationFactory();
        var (anna, _) = await TestData.SignIn(factory, "anna");
        var (bence, _) = await TestData.SignIn(factory, "bence");
        await TestData.SeedSong(factory, "loop");
        await Play(anna, "loop");
        await Play(bence, "loop");

        Assert.Equal(HttpStatusCode.NoContent, (await anna.DeleteAsync("/api/playback/wrapped")).StatusCode);

        Assert.Equal(0, await RecentCount(anna));
        Assert.Equal(1, await RecentCount(bence));
        Assert.Equal(1, await TestData.WithContext(factory, context => context.RecentlyPlayed.CountAsync()));
    }

    [Fact]
    public async Task OnlyFriendsSeeAProfilesHistoryAndOnlyWhileItIsShared()
    {
        using var factory = new VawesApplicationFactory();
        var (anna, annaId) = await TestData.SignIn(factory, "anna");
        var (bence, benceId) = await TestData.SignIn(factory, "bence");
        await TestData.SeedSong(factory, "loop");
        await Play(anna, "loop");
        var path = $"/api/playback/recent/{annaId}";

        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.CreateClient().GetAsync(path)).StatusCode);
        Assert.Equal(1, await RecentCount(anna, path));
        Assert.Equal(HttpStatusCode.Forbidden, (await bence.GetAsync(path)).StatusCode);

        // Following someone is not enough; they have to follow back.
        await bence.PostAsync($"/api/profiles/{annaId}/follow", null);
        Assert.Equal(HttpStatusCode.Forbidden, (await bence.GetAsync(path)).StatusCode);
        await anna.PostAsync($"/api/profiles/{benceId}/follow", null);
        Assert.Equal(1, await RecentCount(bence, path));

        await anna.PutAsJsonAsync("/api/profiles/me", new { shareListening = false });
        Assert.Equal(HttpStatusCode.Forbidden, (await bence.GetAsync(path)).StatusCode);
        Assert.Equal(1, await RecentCount(anna, path));

        await anna.PutAsJsonAsync("/api/profiles/me", new { shareListening = true });
        await anna.DeleteAsync("/api/playback/recent");
        Assert.Equal(0, await RecentCount(bence, path));
    }

    [Fact]
    public async Task WrappedUsesTheListenersOwnYear()
    {
        using var factory = new VawesApplicationFactory();
        var (client, userId) = await TestData.SignIn(factory, "anna");
        var songId = await TestData.SeedSong(factory, "loop");
        // 23:30 UTC on New Year's Eve is already 2026 in Budapest (UTC+1).
        await AddPlay(factory, userId, songId, new DateTime(2025, 12, 31, 23, 30, 0, DateTimeKind.Utc), 100);

        var budapest = await client.GetFromJsonAsync<JsonElement>("/api/playback/wrapped/2026?offset=60");
        Assert.Equal(1, budapest.GetProperty("playCount").GetInt32());
        Assert.Equal(100, budapest.GetProperty("hours")[0].GetInt64());
        Assert.Equal(100, budapest.GetProperty("months")[0].GetInt64());
        Assert.Equal("2026-01-01", budapest.GetProperty("topDay").GetProperty("date").GetString());
        Assert.Equal(2026, Assert.Single(budapest.GetProperty("years").EnumerateArray().ToArray()).GetInt32());
        Assert.EndsWith("Z", budapest.GetProperty("firstPlay").GetProperty("playedAt").GetString());

        var london = await client.GetFromJsonAsync<JsonElement>("/api/playback/wrapped/2026?offset=0");
        Assert.Equal(0, london.GetProperty("playCount").GetInt32());
        Assert.Equal(JsonValueKind.Null, london.GetProperty("topDay").ValueKind);
        Assert.Equal(JsonValueKind.Null, london.GetProperty("firstPlay").ValueKind);
        Assert.Equal(2025, Assert.Single(london.GetProperty("years").EnumerateArray().ToArray()).GetInt32());

        // An impossible offset counts as the furthest real time zone.
        var far = await client.GetFromJsonAsync<JsonElement>("/api/playback/wrapped/2026?offset=99999");
        Assert.Equal(100, far.GetProperty("hours")[13].GetInt64());
    }

    [Fact]
    public async Task WrappedAddsUpSongsArtistsDaysAndStreaks()
    {
        using var factory = new VawesApplicationFactory();
        var (client, userId) = await TestData.SignIn(factory, "anna");
        var (_, otherId) = await TestData.SignIn(factory, "bence");
        var loop = await TestData.SeedSong(factory, "loop", durationSec: 200);
        var once = await TestData.SeedSong(factory, "once", durationSec: 300);
        DateTime At(int month, int day, int hour) => new(2026, month, day, hour, 0, 0, DateTimeKind.Utc);
        await AddPlay(factory, userId, loop, At(5, 1, 10), 50);
        await AddPlay(factory, userId, loop, At(5, 2, 10), null); // Before seconds were measured: the whole song.
        await AddPlay(factory, userId, once, At(5, 3, 22), 90);
        await AddPlay(factory, userId, loop, At(5, 10, 10), 999999); // Broken value: capped.
        await AddPlay(factory, otherId, once, At(5, 4, 10), 100);
        await AddPlay(factory, userId, once, new DateTime(2024, 3, 1, 0, 0, 0, DateTimeKind.Utc), 100);

        var wrapped = await client.GetFromJsonAsync<JsonElement>("/api/playback/wrapped/2026?offset=0");

        const int cap = 4 * 3600;
        Assert.Equal(2026, wrapped.GetProperty("year").GetInt32());
        Assert.Equal(new[] { 2026, 2024 }, wrapped.GetProperty("years").EnumerateArray().Select(year => year.GetInt32()).ToArray());
        Assert.Equal(50 + 200 + 90 + cap, wrapped.GetProperty("totalSeconds").GetInt64());
        Assert.Equal(4, wrapped.GetProperty("playCount").GetInt32());
        Assert.Equal(2, wrapped.GetProperty("songCount").GetInt32());
        Assert.Equal(2, wrapped.GetProperty("artistCount").GetInt32());
        var topSong = wrapped.GetProperty("topSongs")[0];
        Assert.Equal("loop", topSong.GetProperty("songId").GetString());
        Assert.Equal(3, topSong.GetProperty("plays").GetInt32());
        var topArtist = wrapped.GetProperty("topArtists")[0];
        Assert.Equal("artist-loop", topArtist.GetProperty("artistId").GetString());
        Assert.Equal("Artist of loop", topArtist.GetProperty("name").GetString());
        Assert.Equal(24, wrapped.GetProperty("hours").GetArrayLength());
        Assert.Equal(90, wrapped.GetProperty("hours")[22].GetInt64());
        Assert.Equal(12, wrapped.GetProperty("months").GetArrayLength());
        Assert.Equal("2026-05-10", wrapped.GetProperty("topDay").GetProperty("date").GetString());
        Assert.Equal(3, wrapped.GetProperty("longestStreakDays").GetInt32());
        Assert.Equal("loop", wrapped.GetProperty("firstPlay").GetProperty("songId").GetString());

        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.CreateClient().GetAsync("/api/playback/wrapped/2026")).StatusCode);
    }

    [Fact]
    public async Task SongsSayWhetherTheyAreMadeWithAi()
    {
        using var factory = new VawesApplicationFactory();
        var (client, _) = await TestData.SignIn(factory, "anna");
        await TestData.SeedSong(factory, "robot", isAi: true);
        await TestData.SeedSong(factory, "human");
        await Play(client, "robot");

        Assert.True((await client.GetFromJsonAsync<JsonElement>("/api/songs/robot")).GetProperty("is_ai").GetBoolean());
        Assert.False((await client.GetFromJsonAsync<JsonElement>("/api/songs/human")).GetProperty("is_ai").GetBoolean());
        var recent = await client.GetFromJsonAsync<JsonElement>("/api/playback/recent");
        Assert.True(recent.GetProperty("items")[0].GetProperty("is_ai").GetBoolean());
    }
}
