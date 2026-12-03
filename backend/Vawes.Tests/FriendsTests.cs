using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Vawes.Tests;

public sealed class FriendsTests
{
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

    [Fact]
    public async Task MutualFollowMakesFriends()
    {
        using var factory = new VawesApplicationFactory();
        var (anna, annaId) = await SignIn(factory, "anna");
        var (bence, benceId) = await SignIn(factory, "bence");

        await anna.PostAsync($"/api/profiles/{benceId}/follow", null);

        var seenByBence = await bence.GetFromJsonAsync<JsonElement>($"/api/profiles/{annaId}");
        Assert.True(seenByBence.GetProperty("followsYou").GetBoolean());
        Assert.False(seenByBence.GetProperty("isFriend").GetBoolean());
        Assert.Empty(await bence.GetFromJsonAsync<JsonElement[]>("/api/profiles/me/friends") ?? []);

        await bence.PostAsync($"/api/profiles/{annaId}/follow", null);

        var seenByAnna = await anna.GetFromJsonAsync<JsonElement>($"/api/profiles/{benceId}");
        Assert.True(seenByAnna.GetProperty("isFriend").GetBoolean());
        var friends = await anna.GetFromJsonAsync<JsonElement[]>("/api/profiles/me/friends");
        Assert.Equal(benceId, Assert.Single(friends!).GetProperty("id").GetInt32());

        await bence.DeleteAsync($"/api/profiles/{annaId}/follow");
        Assert.Empty(await anna.GetFromJsonAsync<JsonElement[]>("/api/profiles/me/friends") ?? []);
    }
}
