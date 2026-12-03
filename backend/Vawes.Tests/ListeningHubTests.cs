using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Vawes.Services;

namespace Vawes.Tests;

public sealed class ListeningHubTests
{
    private static async Task<HttpClient> SignedInClient(VawesApplicationFactory factory)
    {
        var client = factory.CreateClient();
        var registered = await client.PostAsJsonAsync("/api/auth/register", new
        {
            username = "listener",
            email = "listener@example.com",
            password = "StrongPass123",
        });
        Assert.Equal(HttpStatusCode.Created, registered.StatusCode);
        var login = await client.PostAsJsonAsync("/api/auth/login", new
        {
            identifier = "listener",
            password = "StrongPass123",
            rememberMe = false,
        });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        client.DefaultRequestHeaders.Add("Cookie", login.Headers.GetValues("Set-Cookie").First().Split(';')[0]);
        return client;
    }

    [Fact]
    public async Task HubRejectsAnonymousNegotiate()
    {
        using var factory = new VawesApplicationFactory();
        using var anonymous = factory.CreateClient();

        var response = await anonymous.PostAsync("/api/hubs/listening/negotiate?negotiateVersion=1", null);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task SignedInUserCanNegotiate()
    {
        using var factory = new VawesApplicationFactory();
        using var client = await SignedInClient(factory);

        var response = await client.PostAsync("/api/hubs/listening/negotiate?negotiateVersion=1", null);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task TurningSharingOffStoresItAndEndsTheSession()
    {
        using var factory = new VawesApplicationFactory();
        using var client = await SignedInClient(factory);
        var me = await client.GetFromJsonAsync<JsonElement>("/api/auth/me");
        var userId = me.GetProperty("user").GetProperty("id").GetInt32();
        Assert.True(me.GetProperty("user").GetProperty("shareListening").GetBoolean());

        var sessions = factory.Services.GetRequiredService<ListeningSessions>();
        sessions.Update(userId, "song-a", 0, playing: true);

        var update = await client.PutAsJsonAsync("/api/profiles/me", new { shareListening = false });
        Assert.Equal(HttpStatusCode.OK, update.StatusCode);

        me = await client.GetFromJsonAsync<JsonElement>("/api/auth/me");
        Assert.False(me.GetProperty("user").GetProperty("shareListening").GetBoolean());
        Assert.Null(sessions.Get(userId));
    }
}
