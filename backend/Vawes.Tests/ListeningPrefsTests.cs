using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;

namespace Vawes.Tests;

public sealed class ListeningPrefsTests
{
    private const string Path = "/api/profiles/me/listening-prefs";

    private static Task<HttpResponseMessage> Put(HttpClient client, string json) =>
        client.PutAsync(Path, new StringContent(json, Encoding.UTF8, "application/json"));

    [Fact]
    public async Task PrefsAreSavedPerAccount()
    {
        using var factory = new VawesApplicationFactory();
        var (anna, _) = await TestData.SignIn(factory, "anna");
        var (bence, _) = await TestData.SignIn(factory, "bence");
        Assert.Equal(JsonValueKind.Null, (await anna.GetFromJsonAsync<JsonElement>(Path)).GetProperty("prefs").ValueKind);

        Assert.Equal(HttpStatusCode.OK, (await Put(anna, "{\"blockedSongs\":[\"loop\"],\"hideAi\":false}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Put(anna, "{\"blockedSongs\":[\"loop\",\"b\"],\"hideAi\":true}")).StatusCode);

        var prefs = (await anna.GetFromJsonAsync<JsonElement>(Path)).GetProperty("prefs");
        Assert.Equal(2, prefs.GetProperty("blockedSongs").GetArrayLength());
        Assert.True(prefs.GetProperty("hideAi").GetBoolean());
        Assert.Equal(JsonValueKind.Null, (await bence.GetFromJsonAsync<JsonElement>(Path)).GetProperty("prefs").ValueKind);
    }

    [Fact]
    public async Task OnlyAReasonablySmallObjectFromASignedInUserIsAccepted()
    {
        using var factory = new VawesApplicationFactory();
        var (client, _) = await TestData.SignIn(factory, "anna");

        Assert.Equal(HttpStatusCode.BadRequest, (await Put(client, "[1,2]")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Put(client, "\"text\"")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Put(client, "{broken")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Put(client, $"{{\"a\":\"{new string('x', 65 * 1024)}\"}}")).StatusCode);
        Assert.Equal(JsonValueKind.Null, (await client.GetFromJsonAsync<JsonElement>(Path)).GetProperty("prefs").ValueKind);

        var anonymous = factory.CreateClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.GetAsync(Path)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Put(anonymous, "{}")).StatusCode);
    }
}
