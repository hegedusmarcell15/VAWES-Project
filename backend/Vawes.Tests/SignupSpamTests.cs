using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Vawes.Models;
using Vawes.Services;

namespace Vawes.Tests;

public sealed class SignupSpamTests
{
    private const string Password = "StrongPass123";

    private sealed class CountingSender : IEmailSender
    {
        public int Sent { get; private set; }

        public Task SendPasswordResetEmailAsync(string recipient, string resetUrl, CancellationToken cancellationToken) =>
            Task.CompletedTask;

        public Task SendConfirmationCodeAsync(string recipient, string code, CancellationToken cancellationToken)
        {
            Sent++;
            return Task.CompletedTask;
        }
    }

    private sealed class FakeTurnstile(bool pass) : ITurnstileVerifier
    {
        public List<string?> Tokens { get; } = [];

        public Task<bool> VerifyAsync(string? token, string? remoteIp, CancellationToken cancellationToken)
        {
            Tokens.Add(token);
            return Task.FromResult(pass && !string.IsNullOrEmpty(token));
        }
    }

    private static (VawesApplicationFactory Factory, CountingSender Sender, FakeTurnstile Turnstile, HttpClient Client) Start(
        bool humanPasses = true, Dictionary<string, string?>? settings = null)
    {
        var sender = new CountingSender();
        var turnstile = new FakeTurnstile(humanPasses);
        var all = new Dictionary<string, string?> { ["Signup:MinFormMilliseconds"] = "2000" };
        foreach (var (key, value) in settings ?? []) all[key] = value;
        var factory = new VawesApplicationFactory(
            requireEmailConfirmation: true, emailSender: sender, turnstile: turnstile, settings: all);
        return (factory, sender, turnstile, factory.CreateClient());
    }

    private static Task<HttpResponseMessage> Register(
        HttpClient client, string name, string? email = null, string website = "", int formMs = 5000, string? token = "human") =>
        client.PostAsJsonAsync("/api/auth/register", new
        {
            username = name,
            email = email ?? $"{name}@example.com",
            password = Password,
            turnstileToken = token,
            website,
            formMs,
        });

    private static async Task<int> UserCount(VawesApplicationFactory factory)
    {
        using var scope = factory.Services.CreateScope();
        return await scope.ServiceProvider.GetRequiredService<VaweContext>().Users.CountAsync();
    }

    [Fact]
    public async Task AHumanSignupGoesThrough()
    {
        var (factory, sender, turnstile, client) = Start();
        using var _ = factory;

        var created = await Register(client, "person");

        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        Assert.Equal("human", Assert.Single(turnstile.Tokens));
        Assert.Equal(1, sender.Sent);
    }

    [Fact]
    public async Task FailedHumanCheckCreatesNothingAndSendsNothing()
    {
        var (factory, sender, _, client) = Start(humanPasses: false);
        using var __ = factory;

        var created = await Register(client, "robot");

        Assert.Equal(HttpStatusCode.BadRequest, created.StatusCode);
        Assert.Equal(0, await UserCount(factory));
        Assert.Equal(0, sender.Sent);
    }

    [Fact]
    public async Task FilledTrapFieldOrTooFastFormIsRejected()
    {
        var (factory, sender, turnstile, client) = Start();
        using var _ = factory;

        var trapped = await Register(client, "trapped", website: "http://spam.example");
        var hasty = await Register(client, "hasty", formMs: 400);

        Assert.Equal(HttpStatusCode.BadRequest, trapped.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, hasty.StatusCode);
        Assert.Equal(0, await UserCount(factory));
        Assert.Equal(0, sender.Sent);
        Assert.Empty(turnstile.Tokens);
    }

    [Fact]
    public async Task ThrowawayEmailDomainsAreRefused()
    {
        var (factory, sender, _, client) = Start();
        using var __ = factory;

        var throwaway = await Register(client, "throwaway", email: "someone@mailinator.com");
        var subdomain = await Register(client, "subdomain", email: "someone@inbox.mailinator.com");

        Assert.Equal(HttpStatusCode.BadRequest, throwaway.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, subdomain.StatusCode);
        Assert.Equal(0, await UserCount(factory));
        Assert.Equal(0, sender.Sent);
    }

    [Fact]
    public void EverydayProvidersAreNotThrowaway()
    {
        Assert.False(DisposableEmailDomains.IsDisposable("someone@gmail.com"));
        Assert.False(DisposableEmailDomains.IsDisposable("someone@freemail.hu"));
        Assert.True(DisposableEmailDomains.IsDisposable("Someone@Mailinator.com"));
    }

    [Fact]
    public async Task AnAccountGetsAtMostFiveCodes()
    {
        var (factory, sender, _, client) = Start();
        using var _ = factory;
        await Register(client, "bombed");

        for (var resend = 0; resend < 8; resend++)
        {
            using (var scope = factory.Services.CreateScope())
            {
                var context = scope.ServiceProvider.GetRequiredService<VaweContext>();
                var user = await context.Users.SingleAsync();
                user.ConfirmCodeSentAt = DateTime.UtcNow.AddMinutes(-2);
                await context.SaveChangesAsync();
            }
            await client.PostAsJsonAsync("/api/auth/resend-code", new { email = "bombed@example.com" });
        }

        Assert.Equal(5, sender.Sent);
    }

    [Fact]
    public async Task SignupsPauseWhenTheDailyEmailBudgetIsSpent()
    {
        var (factory, sender, _, client) = Start(settings: new() { ["Email:DailyConfirmationLimit"] = "2" });
        using var _ = factory;

        Assert.Equal(HttpStatusCode.Created, (await Register(client, "first")).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await Register(client, "second")).StatusCode);
        var third = await Register(client, "third");

        Assert.Equal(HttpStatusCode.ServiceUnavailable, third.StatusCode);
        Assert.Equal(2, sender.Sent);
        Assert.Equal(2, await UserCount(factory));
    }

    [Fact]
    public async Task SignupFormGetsTheTurnstileSiteKey()
    {
        var (factory, _, _, client) = Start(settings: new() { ["Turnstile:SiteKey"] = "public-site-key" });
        using var _ = factory;

        var config = await client.GetFromJsonAsync<Dictionary<string, string>>("/api/auth/signup-config");

        Assert.Equal("public-site-key", config!["turnstileSiteKey"]);
    }
}
