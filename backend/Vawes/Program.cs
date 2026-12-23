using Vawes.Models;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using Scalar.AspNetCore;
using System.Security.Cryptography.X509Certificates;
namespace Vawes
{
    public partial class Program
    {
        public static async Task Main(string[] args)
        {
            var builder = WebApplication.CreateBuilder(args);

            var connectionString = builder.Configuration.GetConnectionString("Mysql")
                ?? throw new InvalidOperationException(
                    "Connection string 'Mysql' is not configured. Set ConnectionStrings__Mysql before starting the API.");

            builder.Services.AddDbContext<VaweContext>(options =>
                options.UseMySQL(connectionString));
            builder.Services.AddScoped<IPasswordHasher<User>, PasswordHasher<User>>();
            builder.Services.AddSingleton<Vawes.Security.AdminEmailAllowlist>();
            builder.Services.AddScoped<IAuthorizationHandler, Vawes.Security.AdminAccessAuthorizationHandler>();
            builder.Services.AddSingleton<Vawes.Services.MusicStorage>();
            builder.Services.AddScoped<Vawes.Services.IEmailSender, Vawes.Services.EmailService>();
            builder.Services.AddSingleton<Vawes.Services.EmailBudget>();
            builder.Services.AddHttpClient<Vawes.Services.ITurnstileVerifier, Vawes.Services.TurnstileVerifier>(client =>
                client.Timeout = TimeSpan.FromSeconds(10));
            builder.Services.AddMemoryCache();
            // Artwork providers, ordered by speed and Hungarian coverage:
            // Deezer, Apple iTunes Search, then optional keyed sources (Spotify,
            // Last.fm), TheAudioDB, and the open-source MusicBrainz + Cover Art
            // Archive chain as a slower last resort. The no-key providers always
            // work; the keyed ones are simply skipped until configured. Every
            // result is downloaded and self-hosted through CoverImageStore
            // before it reaches the client — no third-party hotlinks.
            builder.Services.AddHttpClient<Vawes.Services.CoverArtArchiveLookup>(client =>
            {
                client.Timeout = TimeSpan.FromSeconds(8);
                client.DefaultRequestHeaders.UserAgent.ParseAdd("VAWES/1.0 (+https://vawes.app)");
            });
            builder.Services.AddHttpClient<Vawes.Services.DeezerArtworkLookup>(client =>
            {
                client.Timeout = TimeSpan.FromSeconds(5);
                client.DefaultRequestHeaders.UserAgent.ParseAdd("VAWES/1.0 (+https://vawes.app)");
            });
            builder.Services.AddHttpClient<Vawes.Services.ItunesArtworkLookup>(client =>
            {
                client.Timeout = TimeSpan.FromSeconds(6);
                client.DefaultRequestHeaders.UserAgent.ParseAdd("VAWES/1.0 (+https://vawes.app)");
            });
            // Optional keyed sources — registered always, no-op until configured:
            //   Spotify:  Spotify__ClientId / Spotify__ClientSecret (free Spotify app)
            //   LastFm:   LastFm__ApiKey (free Last.fm API key)
            // TheAudioDB needs no key (public test key; AudioDb__ApiKey optional).
            builder.Services.AddHttpClient<Vawes.Services.SpotifyArtworkLookup>(client =>
            {
                client.Timeout = TimeSpan.FromSeconds(8);
                client.DefaultRequestHeaders.UserAgent.ParseAdd("VAWES/1.0 (+https://vawes.app)");
            });
            builder.Services.AddHttpClient<Vawes.Services.LastFmArtworkLookup>(client =>
            {
                client.Timeout = TimeSpan.FromSeconds(6);
                client.DefaultRequestHeaders.UserAgent.ParseAdd("VAWES/1.0 (+https://vawes.app)");
            });
            builder.Services.AddHttpClient<Vawes.Services.TheAudioDbLookup>(client =>
            {
                client.Timeout = TimeSpan.FromSeconds(6);
                client.DefaultRequestHeaders.UserAgent.ParseAdd("VAWES/1.0 (+https://vawes.app)");
            });
            builder.Services.AddHttpClient<Vawes.Services.CoverImageStore>(client => { client.Timeout = TimeSpan.FromSeconds(10); client.DefaultRequestHeaders.UserAgent.ParseAdd("VAWES/1.0 (+https://vawes.app)"); });
            builder.Services.AddTransient<Vawes.Services.IArtworkLookup>(sp => new Vawes.Services.ChainedArtworkLookup(
                sp.GetRequiredService<Vawes.Services.DeezerArtworkLookup>(),
                sp.GetRequiredService<Vawes.Services.ItunesArtworkLookup>(),
                sp.GetRequiredService<Vawes.Services.SpotifyArtworkLookup>(),
                sp.GetRequiredService<Vawes.Services.LastFmArtworkLookup>(),
                sp.GetRequiredService<Vawes.Services.TheAudioDbLookup>(),
                sp.GetRequiredService<Vawes.Services.CoverArtArchiveLookup>()));
            builder.Services.AddScoped<Vawes.Services.ArtworkService>();
            builder.Services.AddHostedService<Vawes.Services.ArtworkBackfillService>();
            builder.Services.AddHostedService<Vawes.Services.UnconfirmedAccountSweeper>();

            builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
                .AddCookie(options =>
                {
                    options.Cookie.Name = "__Host-vawes-session";
                    options.Cookie.HttpOnly = true;
                    options.Cookie.SecurePolicy = CookieSecurePolicy.Always;
                    options.Cookie.SameSite = SameSiteMode.None;
                    options.Cookie.Path = "/";
                    options.SlidingExpiration = true;
                    options.ExpireTimeSpan = TimeSpan.FromHours(12);
                    options.Events.OnRedirectToLogin = context =>
                    {
                        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                        return Task.CompletedTask;
                    };
                    options.Events.OnRedirectToAccessDenied = context =>
                    {
                        context.Response.StatusCode = StatusCodes.Status403Forbidden;
                        return Task.CompletedTask;
                    };
                });
            builder.Services.AddAuthorization(options =>
            {
                options.AddPolicy(Vawes.Security.AdminEmailAllowlist.PolicyName, policy =>
                {
                    policy.RequireAuthenticatedUser();
                    policy.AddRequirements(new Vawes.Security.AdminAccessRequirement());
                });
            });
            var dataProtectionPath = builder.Configuration["DataProtection:KeysPath"];
var certificatePath = builder.Configuration["DataProtection:CertificatePath"];
var certificatePassword = builder.Configuration["DataProtection:CertificatePassword"];

if (!string.IsNullOrWhiteSpace(dataProtectionPath))
{
    Directory.CreateDirectory(dataProtectionPath);

    if (string.IsNullOrWhiteSpace(certificatePath) ||
        string.IsNullOrWhiteSpace(certificatePassword))
    {
        throw new InvalidOperationException("Data Protection certificate configuration is missing.");
    }

    var certificate = X509CertificateLoader.LoadPkcs12FromFile(
        certificatePath,
        certificatePassword,
        X509KeyStorageFlags.EphemeralKeySet
    );

    builder.Services.AddDataProtection()
        .PersistKeysToFileSystem(new DirectoryInfo(dataProtectionPath))
        .ProtectKeysWithCertificate(certificate)
        .SetApplicationName("VAWES");
}
            builder.Services.AddRateLimiter(options =>
            {
                options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
                options.AddPolicy("auth", context =>
                    RateLimitPartition.GetFixedWindowLimiter(
                        Vawes.Security.ClientAddress.For(context),
                        _ => new FixedWindowRateLimiterOptions
                        {
                            PermitLimit = 10,
                            Window = TimeSpan.FromMinutes(1),
                            QueueLimit = 0,
                            AutoReplenishment = true,
                        }));
            });

            // Add services to the container.

            builder.Services.AddCors(options =>
            {
                options.AddPolicy("Frontend", policy =>
                {
                    policy.WithOrigins(Vawes.Security.FrontendOriginValidator.GetAllowedOrigins(builder.Configuration))
                        .AllowAnyHeader()
                        .AllowAnyMethod()
                        .AllowCredentials();
                });
            });

            builder.Services.AddControllers();

            // Live "Listening now" / "Listen along" (in memory, single API instance).
            // A device's state carries up to 200 song ids, which can pass the default limit of 32 KB.
            builder.Services.AddSignalR(options => options.MaximumReceiveMessageSize = 64 * 1024);
            builder.Services.AddSingleton(TimeProvider.System);
            builder.Services.AddSingleton<Vawes.Services.ListeningSessions>();
            builder.Services.AddSingleton<Vawes.Services.ListeningDevices>();
            builder.Services.AddSingleton<Vawes.Hubs.ListeningNotifier>();
            builder.Services.AddHostedService<Vawes.Hubs.ListeningSweeper>();
            // Learn more about configuring OpenAPI at https://aka.ms/aspnet/openapi
            builder.Services.AddOpenApi();

           var app = builder.Build();

	if (args.Contains("--create-encrypted-key", StringComparer.Ordinal))
	{
    	var keyManager = app.Services.GetRequiredService<
        Microsoft.AspNetCore.DataProtection.KeyManagement.IKeyManager>();

    	var now = DateTimeOffset.UtcNow;

    	keyManager.CreateNewKey(now, now.AddDays(90));

    	Console.WriteLine("Encrypted Data Protection key created successfully.");
    	return;
	}

            // Bring the database up to date with the code before serving requests.
            using (var scope = app.Services.CreateScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<VaweContext>();
                var logger = scope.ServiceProvider.GetRequiredService<ILogger<Program>>();
                await Vawes.Services.SchemaUpgrades.EnsureAsync(db, logger);
            }

            app.UseHttpsRedirection();

            app.UseCors("Frontend");
            app.UseRateLimiter();
            app.UseAuthentication();
            app.UseAuthorization();

            app.MapControllers();
            app.MapHub<Vawes.Hubs.ListeningHub>("/api/hubs/listening");
            app.MapOpenApi();
            app.MapScalarApiReference();

            app.Run();
        }
    }
}

