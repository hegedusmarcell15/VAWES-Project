using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Vawes.Models;

namespace Vawes.Tests;

/// <summary>Accounts and songs shared by the listening and playlist tests.</summary>
internal static class TestData
{
    public static async Task<(HttpClient Client, int Id)> SignIn(VawesApplicationFactory factory, string name)
    {
        var client = factory.CreateClient();
        var registered = await client.PostAsJsonAsync("/api/auth/register", new { username = name, email = $"{name}@example.com", password = "StrongPass123" });
        Assert.Equal(HttpStatusCode.Created, registered.StatusCode);
        var login = await client.PostAsJsonAsync("/api/auth/login", new { identifier = name, password = "StrongPass123", rememberMe = false });
        client.DefaultRequestHeaders.Add("Cookie", login.Headers.GetValues("Set-Cookie").First().Split(';')[0]);
        var me = await client.GetFromJsonAsync<JsonElement>("/api/auth/me");
        return (client, me.GetProperty("user").GetProperty("id").GetInt32());
    }

    /// <summary>Adds a song whose public id is <paramref name="slug"/>; returns its database id.</summary>
    public static Task<int> SeedSong(VawesApplicationFactory factory, string slug, int durationSec = 200, bool isAi = false) =>
        WithContext(factory, async context =>
        {
            var song = new Song
            {
                Title = slug,
                Slug = slug,
                Artist = new Artist { Name = $"Artist of {slug}", Slug = $"artist-{slug}", CreatedAt = DateTime.UtcNow },
                DurationSec = durationSec,
                FilePath = $"uploads/{slug}.mp3",
                UploadedAt = DateTime.UtcNow,
                IsAi = isAi,
            };
            context.Songs.Add(song);
            await context.SaveChangesAsync();
            return song.Id;
        });

    public static async Task<T> WithContext<T>(VawesApplicationFactory factory, Func<VaweContext, Task<T>> work)
    {
        using var scope = factory.Services.CreateScope();
        return await work(scope.ServiceProvider.GetRequiredService<VaweContext>());
    }
}
