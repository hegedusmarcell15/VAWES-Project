using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Vawes.Models;
using Vawes.Security;
using Vawes.Services;

namespace Vawes.Tests;

public sealed class EmailConfirmationTests
{
    private const string Password = "StrongPass123";

    private sealed class CapturingSender : IEmailSender
    {
        public List<(string To, string Code)> Codes { get; } = [];
        public bool Fail { get; set; }

        public Task SendPasswordResetEmailAsync(string recipient, string resetUrl, CancellationToken cancellationToken) =>
            Task.CompletedTask;

        public Task SendConfirmationCodeAsync(string recipient, string code, CancellationToken cancellationToken)
        {
            if (Fail) throw new InvalidOperationException("SMTP is down.");
            Codes.Add((recipient, code));
            return Task.CompletedTask;
        }
    }

    private static (VawesApplicationFactory Factory, CapturingSender Sender, HttpClient Client) Start()
    {
        var sender = new CapturingSender();
        var factory = new VawesApplicationFactory(requireEmailConfirmation: true, emailSender: sender);
        return (factory, sender, factory.CreateClient());
    }

    private static Task<HttpResponseMessage> Register(HttpClient client, string name = "newbie") =>
        client.PostAsJsonAsync("/api/auth/register", new { username = name, email = $"{name}@example.com", password = Password });

    private static Task<HttpResponseMessage> Login(HttpClient client, string name = "newbie") =>
        client.PostAsJsonAsync("/api/auth/login", new { identifier = name, password = Password, rememberMe = false });

    private static Task<HttpResponseMessage> Confirm(HttpClient client, string email, string code) =>
        client.PostAsJsonAsync("/api/auth/confirm-email", new { email, code, rememberMe = false });

    private static async Task<string?> ProblemCode(HttpResponseMessage response)
    {
        using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return body.RootElement.TryGetProperty("code", out var code) ? code.GetString() : null;
    }

    private static async Task Edit(VawesApplicationFactory factory, string username, Action<User> change)
    {
        using var scope = factory.Services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<VaweContext>();
        var user = await context.Users.SingleAsync(candidate => candidate.Username == username);
        change(user);
        await context.SaveChangesAsync();
    }

    [Fact]
    public async Task SignupSendsACodeAndLoginWaitsForIt()
    {
        var (factory, sender, client) = Start();
        using var _ = factory;

        var created = await Register(client);
        var login = await Login(client);

        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var (to, code) = Assert.Single(sender.Codes);
        Assert.Equal("newbie@example.com", to);
        Assert.Matches("^[0-9]{6}$", code);
        Assert.Equal(HttpStatusCode.Forbidden, login.StatusCode);
        Assert.Equal("email_unconfirmed", await ProblemCode(login));
    }

    [Fact]
    public async Task RightCodeConfirmsAndSignsIn()
    {
        var (factory, sender, client) = Start();
        using var _ = factory;
        await Register(client);

        var confirmed = await Confirm(client, "newbie@example.com", sender.Codes[0].Code);

        Assert.Equal(HttpStatusCode.OK, confirmed.StatusCode);
        var cookie = Assert.Single(confirmed.Headers.GetValues("Set-Cookie"));
        var me = new HttpRequestMessage(HttpMethod.Get, "/api/auth/me");
        me.Headers.Add("Cookie", cookie);
        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(me)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Login(client)).StatusCode);
    }

    [Fact]
    public async Task FiveWrongCodesKillTheCode()
    {
        var (factory, sender, client) = Start();
        using var _ = factory;
        await Register(client);
        var right = sender.Codes[0].Code;
        var wrong = right == "000000" ? "111111" : "000000";

        for (var attempt = 0; attempt < 5; attempt++)
            Assert.Equal(HttpStatusCode.BadRequest, (await Confirm(client, "newbie@example.com", wrong)).StatusCode);

        Assert.Equal(HttpStatusCode.BadRequest, (await Confirm(client, "newbie@example.com", right)).StatusCode);
    }

    [Fact]
    public async Task ExpiredCodeIsRejected()
    {
        var (factory, sender, client) = Start();
        using var _ = factory;
        await Register(client);
        await Edit(factory, "newbie", user => user.ConfirmCodeExpiresAt = DateTime.UtcNow.AddMinutes(-1));

        var confirmed = await Confirm(client, "newbie@example.com", sender.Codes[0].Code);

        Assert.Equal(HttpStatusCode.BadRequest, confirmed.StatusCode);
    }

    [Fact]
    public async Task CodeWithSpacesAndUpperCaseEmailStillMatches()
    {
        var (factory, sender, client) = Start();
        using var _ = factory;
        await Register(client);
        var code = sender.Codes[0].Code;

        var confirmed = await Confirm(client, " NewBie@Example.com ", $"{code[..3]} {code[3..]}");

        Assert.Equal(HttpStatusCode.OK, confirmed.StatusCode);
    }

    [Fact]
    public async Task ResendWaitsSixtySecondsAndHidesUnknownAddresses()
    {
        var (factory, sender, client) = Start();
        using var _ = factory;
        await Register(client);

        var tooSoon = await client.PostAsJsonAsync("/api/auth/resend-code", new { email = "newbie@example.com" });
        await Edit(factory, "newbie", user => user.ConfirmCodeSentAt = DateTime.UtcNow.AddSeconds(-61));
        var later = await client.PostAsJsonAsync("/api/auth/resend-code", new { email = "newbie@example.com" });
        var unknown = await client.PostAsJsonAsync("/api/auth/resend-code", new { email = "nobody@example.com" });

        Assert.Equal(HttpStatusCode.OK, tooSoon.StatusCode);
        Assert.Equal(HttpStatusCode.OK, later.StatusCode);
        Assert.Equal(HttpStatusCode.OK, unknown.StatusCode);
        Assert.Equal(await tooSoon.Content.ReadAsStringAsync(), await unknown.Content.ReadAsStringAsync());
        Assert.Equal(2, sender.Codes.Count);
        // The new code replaces the old one (skip in the one-in-a-million case that both are equal).
        if (sender.Codes[0].Code != sender.Codes[1].Code)
            Assert.Equal(HttpStatusCode.BadRequest, (await Confirm(client, "newbie@example.com", sender.Codes[0].Code)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Confirm(client, "newbie@example.com", sender.Codes[1].Code)).StatusCode);
    }

    [Fact]
    public async Task GatedLoginsSendAtMostOneEmailAMinute()
    {
        var (factory, sender, client) = Start();
        using var _ = factory;
        await Register(client);
        await Edit(factory, "newbie", user => user.ConfirmCodeSentAt = DateTime.UtcNow.AddSeconds(-61));

        await Login(client);
        await Login(client);
        await Login(client);

        Assert.Equal(2, sender.Codes.Count);
    }

    [Fact]
    public async Task SignupStillWorksWhenEmailFails()
    {
        var (factory, sender, client) = Start();
        using var _ = factory;
        sender.Fail = true;

        var created = await Register(client);

        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        using var scope = factory.Services.CreateScope();
        var user = Assert.Single(scope.ServiceProvider.GetRequiredService<VaweContext>().Users);
        Assert.False(user.EmailConfirmed);
    }

    [Fact]
    public async Task SweeperDeletesOnlyStaleUnconfirmedAccounts()
    {
        using var factory = new VawesApplicationFactory();
        using var scope = factory.Services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<VaweContext>();
        var now = DateTime.UtcNow;
        User Make(string name, bool confirmed, double hoursAgo) => new()
        {
            Username = name, Email = $"{name}@example.com", PasswordHash = "x",
            EmailConfirmed = confirmed, CreatedAt = now.AddHours(-hoursAgo),
        };
        context.Users.AddRange(Make("stale", false, 25), Make("fresh", false, 1), Make("kept", true, 25));
        await context.SaveChangesAsync();

        var deleted = await UnconfirmedAccountSweeper.SweepAsync(context, now);

        Assert.Equal(1, deleted);
        Assert.Equal(["fresh", "kept"], context.Users.Select(user => user.Username).OrderBy(name => name).ToArray());
    }

    [Fact]
    public void ClientAddressPrefersCloudflareHeader()
    {
        var withHeader = new DefaultHttpContext();
        withHeader.Connection.RemoteIpAddress = IPAddress.Parse("172.18.0.1");
        withHeader.Request.Headers["CF-Connecting-IP"] = "203.0.113.7";
        var without = new DefaultHttpContext();
        without.Connection.RemoteIpAddress = IPAddress.Parse("198.51.100.4");

        Assert.Equal("203.0.113.7", ClientAddress.For(withHeader));
        Assert.Equal("198.51.100.4", ClientAddress.For(without));
    }
}
