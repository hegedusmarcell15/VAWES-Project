using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Vawes.Models;
using Vawes.Services;

namespace Vawes.Tests;

public sealed class PlaylistHistoryTests
{
    private static async Task<string> CreatePlaylist(HttpClient client, string name)
    {
        var response = await client.PostAsJsonAsync("/api/playlists", new { name });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetString()!;
    }

    private static async Task Update(HttpClient client, string id, string name, params string[] songIds)
    {
        var response = await client.PutAsJsonAsync($"/api/playlists/{id}", new { name, songIds });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    private static async Task<JsonElement[]> History(HttpClient client, string id) =>
        await client.GetFromJsonAsync<JsonElement[]>($"/api/playlists/{id}/history") ?? [];

    private static string?[] Strings(JsonElement parent, string property) =>
        parent.GetProperty(property).EnumerateArray().Select(item => item.GetString()).ToArray();

    private static async Task SeedSongs(VawesApplicationFactory factory)
    {
        foreach (var slug in new[] { "a", "b", "c" }) await TestData.SeedSong(factory, slug);
    }

    [Fact]
    public async Task EveryKindOfChangeIsListedNewestFirst()
    {
        using var factory = new VawesApplicationFactory();
        var (client, userId) = await TestData.SignIn(factory, "anna");
        await SeedSongs(factory);
        var id = await CreatePlaylist(client, "Mix");

        await Update(client, id, "Mix", "a", "b");
        await client.PostAsJsonAsync($"/api/playlists/{id}/songs", new { songId = "c" });
        await Update(client, id, "Mix", "c", "a", "b");
        await Update(client, id, "Road trip", "c", "a", "b");
        await Update(client, id, "Road trip", "c", "a", "b"); // Nothing changed: not listed.
        await client.DeleteAsync($"/api/playlists/{id}/songs/a");

        var history = await History(client, id);
        Assert.Equal(["removed", "renamed", "reordered", "added", "added"], history.Select(change => change.GetProperty("action").GetString()).ToArray());
        Assert.Equal(["a"], Strings(history[0], "removedSongIds"));
        Assert.Equal("Mix", history[1].GetProperty("oldName").GetString());
        Assert.Equal("Road trip", history[1].GetProperty("newName").GetString());
        Assert.Equal(["c"], Strings(history[3], "addedSongIds"));
        Assert.Equal(["a", "b"], Strings(history[4], "addedSongIds"));
        Assert.Equal(userId, history[0].GetProperty("userId").GetInt32());
        Assert.Equal("anna", history[0].GetProperty("username").GetString());
        Assert.True(history[0].GetProperty("canRestore").GetBoolean());
    }

    [Fact]
    public async Task QuickReordersMergeAndRestoreGoesBackToTheFirstOrder()
    {
        using var factory = new VawesApplicationFactory();
        var (client, _) = await TestData.SignIn(factory, "anna");
        await SeedSongs(factory);
        var id = await CreatePlaylist(client, "Mix");
        await Update(client, id, "Mix", "a", "b", "c");
        await Update(client, id, "Mix", "b", "a", "c");
        await Update(client, id, "Mix", "c", "b", "a");

        var history = await History(client, id);
        Assert.Equal(2, history.Length);
        var changeId = history[0].GetProperty("id").GetInt32();
        var restored = await client.PostAsync($"/api/playlists/{id}/history/{changeId}/restore", null);

        Assert.Equal(HttpStatusCode.OK, restored.StatusCode);
        Assert.Equal(["a", "b", "c"], Strings(await restored.Content.ReadFromJsonAsync<JsonElement>(), "song_ids"));
        Assert.Equal(["a", "b", "c"], Strings(await client.GetFromJsonAsync<JsonElement>($"/api/playlists/{id}"), "song_ids"));
        Assert.Equal("restored", (await History(client, id))[0].GetProperty("action").GetString());
    }

    [Fact]
    public async Task RestoreBringsBackTheNameAndSkipsDeletedSongs()
    {
        using var factory = new VawesApplicationFactory();
        var (client, _) = await TestData.SignIn(factory, "anna");
        await SeedSongs(factory);
        var id = await CreatePlaylist(client, "Mix");
        await Update(client, id, "Mix", "a", "b", "c");
        await Update(client, id, "Other", "c");
        var changeId = (await History(client, id))[0].GetProperty("id").GetInt32();
        await TestData.WithContext(factory, async context =>
        {
            context.Songs.Remove(await context.Songs.SingleAsync(song => song.Slug == "b"));
            return await context.SaveChangesAsync();
        });

        var response = await client.PostAsync($"/api/playlists/{id}/history/{changeId}/restore", null);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var playlist = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Mix", playlist.GetProperty("name").GetString());
        Assert.Equal(["a", "c"], Strings(playlist, "song_ids"));
        Assert.True(playlist.GetProperty("is_owner").GetBoolean());
    }

    [Fact]
    public async Task OnlyTheOwnerAndCollaboratorsReachTheHistory()
    {
        using var factory = new VawesApplicationFactory();
        var (owner, _) = await TestData.SignIn(factory, "anna");
        var (helper, _) = await TestData.SignIn(factory, "bence");
        var (outsider, _) = await TestData.SignIn(factory, "cili");
        await SeedSongs(factory);
        var id = await CreatePlaylist(owner, "Mix");
        var otherId = await CreatePlaylist(outsider, "Mine");
        await owner.PostAsJsonAsync($"/api/playlists/{id}/collaborators", new { username = "bence" });
        await Update(owner, id, "Mix", "a", "b");
        await Update(owner, id, "New name", "a", "b");
        await Update(helper, id, "Ignored", "a");

        var history = await History(helper, id);
        Assert.Equal(["removed", "renamed", "added"], history.Select(change => change.GetProperty("action").GetString()).ToArray());
        Assert.Equal("bence", history[0].GetProperty("username").GetString());
        // Collaborators can't rename a playlist, so they can't undo a rename either.
        Assert.False(history[1].GetProperty("canRestore").GetBoolean());
        var removedId = history[0].GetProperty("id").GetInt32();
        var renamedId = history[1].GetProperty("id").GetInt32();

        Assert.Equal(HttpStatusCode.NotFound, (await outsider.GetAsync($"/api/playlists/{id}/history")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await outsider.PostAsync($"/api/playlists/{id}/history/{removedId}/restore", null)).StatusCode);
        // A change id from another playlist is no way in.
        Assert.Equal(HttpStatusCode.NotFound, (await outsider.PostAsync($"/api/playlists/{otherId}/history/{removedId}/restore", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.CreateClient().GetAsync($"/api/playlists/{id}/history")).StatusCode);

        Assert.Equal(HttpStatusCode.Forbidden, (await helper.PostAsync($"/api/playlists/{id}/history/{renamedId}/restore", null)).StatusCode);
        var restored = await helper.PostAsync($"/api/playlists/{id}/history/{removedId}/restore", null);
        Assert.Equal(HttpStatusCode.OK, restored.StatusCode);
        var playlist = await restored.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(["a", "b"], Strings(playlist, "song_ids"));
        Assert.Equal("New name", playlist.GetProperty("name").GetString());
    }

    [Fact]
    public async Task OldChangesAreDropped()
    {
        using var factory = new VawesApplicationFactory();
        var (client, userId) = await TestData.SignIn(factory, "anna");
        await SeedSongs(factory);
        var id = await CreatePlaylist(client, "Mix");
        var playlistId = await TestData.WithContext(factory, async context =>
        {
            var playlist = await context.Playlists.SingleAsync(item => item.Slug == id);
            for (var i = 0; i < PlaylistHistory.MaxPerPlaylist; i++)
            {
                context.PlaylistChanges.Add(new PlaylistChange
                {
                    PlaylistId = playlist.Id,
                    UserId = userId,
                    Action = PlaylistHistory.Renamed,
                    BeforeName = $"Name {i}",
                    AfterName = $"Name {i + 1}",
                });
            }
            await context.SaveChangesAsync();
            return playlist.Id;
        });

        await Update(client, id, "Mix", "a");

        Assert.Equal(PlaylistHistory.MaxPerPlaylist, await TestData.WithContext(factory, context =>
            context.PlaylistChanges.CountAsync(change => change.PlaylistId == playlistId)));
        Assert.Equal(100, (await History(client, id)).Length);
    }
}
