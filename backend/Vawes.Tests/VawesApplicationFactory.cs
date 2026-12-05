using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Vawes.Models;
using Vawes.Services;

namespace Vawes.Tests;

internal sealed class VawesApplicationFactory(
    bool requireEmailConfirmation = false,
    IEmailSender? emailSender = null,
    ITurnstileVerifier? turnstile = null,
    IDictionary<string, string?>? settings = null)
    : WebApplicationFactory<Vawes.Program>
{
    private readonly string databaseName = $"vawes-tests-{Guid.NewGuid():N}";
    private readonly string storageDirectory = Path.Combine(
        Path.GetTempPath(), "vawes-tests", Guid.NewGuid().ToString("N"));

    public string StorageDirectory => storageDirectory;

    static VawesApplicationFactory()
    {
        Environment.SetEnvironmentVariable("ConnectionStrings__Mysql", "server=localhost;database=vawes_tests");
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.ConfigureAppConfiguration((_, configuration) =>
        {
            configuration.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["MusicStorage:Directory"] = storageDirectory,
                ["Admin:AllowedEmails"] = "fxadamg@vawes.app,fxmarcellg@vawes.app,ricsikicsikonyhaja@vawes.app",
                // Most tests sign straight in after registering; EmailConfirmationTests turn the code step on.
                ["Auth:RequireEmailConfirmation"] = requireEmailConfirmation ? "true" : "false",
                // Tests post forms instantly; SignupSpamTests turn the minimum fill time back on.
                ["Signup:MinFormMilliseconds"] = "0",
            });
            if (settings is not null) configuration.AddInMemoryCollection(settings);
        });

        builder.ConfigureServices(services =>
        {
            services.RemoveAll<DbContextOptions<VaweContext>>();
            services.RemoveAll<DbContextOptions>();
            services.RemoveAll<IDbContextOptionsConfiguration<VaweContext>>();
            services.RemoveAll<VaweContext>();
            services.AddDbContext<VaweContext>(options =>
                options.UseInMemoryDatabase(databaseName)
                    .ConfigureWarnings(warnings => warnings.Ignore(InMemoryEventId.TransactionIgnoredWarning)));
            // No real Cloudflare in tests: a human check that always passes unless a test brings its own.
            services.RemoveAll<ITurnstileVerifier>();
            services.AddSingleton(turnstile ?? new PassingTurnstile());
            if (emailSender is not null)
            {
                services.RemoveAll<IEmailSender>();
                services.AddSingleton(emailSender);
            }
        });
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing && Directory.Exists(storageDirectory))
            Directory.Delete(storageDirectory, recursive: true);
    }
}

internal sealed class PassingTurnstile : ITurnstileVerifier
{
    public Task<bool> VerifyAsync(string? token, string? remoteIp, CancellationToken cancellationToken) =>
        Task.FromResult(true);
}
