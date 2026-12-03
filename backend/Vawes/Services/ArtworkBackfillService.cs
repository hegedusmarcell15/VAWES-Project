using System.Collections.Concurrent;
using Microsoft.EntityFrameworkCore;
using Vawes.Models;

namespace Vawes.Services;

/// <summary>
/// Keeps the catalogue's artwork complete forever, without any manual work.
///
/// Every run looks for albums, tracks and artists that still have no artwork
/// (or only a hotlinked third-party URL) and lets <see cref="ArtworkService"/>
/// resolve and self-host it. Entities that produced no result are retried only
/// after a cool-down, so one stubborn track cannot starve the rest of the
/// queue. Runs are deliberately small and spaced out to respect the free
/// providers' rate limits (MusicBrainz in particular).
/// </summary>
public sealed class ArtworkBackfillService(
    IServiceScopeFactory scopeFactory,
    IConfiguration configuration,
    ILogger<ArtworkBackfillService> logger) : BackgroundService
{
    private readonly ConcurrentDictionary<string, DateTime> lastAttempts = new(StringComparer.Ordinal);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var options = BackfillOptions.From(configuration);
        if (!options.Enabled)
        {
            logger.LogInformation("Artwork backfill is disabled.");
            return;
        }

        logger.LogInformation(
            "Artwork backfill scheduled: first run in {Delay} min, then every {Interval} h, batch {Batch}.",
            options.InitialDelay.TotalMinutes, options.Interval.TotalHours, options.BatchSize);

        try
        {
            await Task.Delay(options.InitialDelay, stoppingToken);
        }
        catch (OperationCanceledException)
        {
            return;
        }

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await RunOnceAsync(options, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
            catch (Exception exception)
            {
                logger.LogError(exception, "Artwork backfill run failed; will retry on the next interval.");
            }

            try
            {
                await Task.Delay(options.Interval, stoppingToken);
            }
            catch (OperationCanceledException)
            {
                return;
            }
        }
    }

    private async Task RunOnceAsync(BackfillOptions options, CancellationToken cancellationToken)
    {
        using var scope = scopeFactory.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<VaweContext>();
        var artwork = scope.ServiceProvider.GetRequiredService<ArtworkService>();

        var sweep = new ArtworkSweepResult();
        var now = DateTime.UtcNow;

        var albums = await context.Albums
            .Include(album => album.Artist)
            .Where(album => album.CoverUrl == null || !album.CoverUrl.StartsWith("/api/"))
            .OrderBy(album => album.Id)
            .ToListAsync(cancellationToken);

        foreach (var album in albums)
        {
            if (cancellationToken.IsCancellationRequested) break;
            if (!ShouldAttempt($"album:{album.Id}", now, options.RetryAfter)) continue;

            var outcome = await artwork.EnsureAlbumArtworkAsync(album, false, cancellationToken);
            sweep.Add(outcome);
            if (outcome == ArtworkOutcome.Updated)
                await context.SaveChangesAsync(cancellationToken);
            if (sweep.Updated + sweep.Missing + sweep.Unchanged >= options.BatchSize) break;
            await DelayAsync(options.RequestDelay, cancellationToken);
        }

        var songs = await context.Songs
            .Include(song => song.Artist)
            .Include(song => song.Album)
            .Where(song => song.CoverUrl == null || !song.CoverUrl.StartsWith("/api/"))
            .OrderBy(song => song.Id)
            .ToListAsync(cancellationToken);

        foreach (var song in songs)
        {
            if (cancellationToken.IsCancellationRequested) break;
            if (!ShouldAttempt($"song:{song.Id}", now, options.RetryAfter)) continue;

            var outcome = await artwork.EnsureSongArtworkAsync(song, false, cancellationToken);
            sweep.Add(outcome);
            if (outcome == ArtworkOutcome.Updated)
                await context.SaveChangesAsync(cancellationToken);
            if (sweep.Updated + sweep.Missing + sweep.Unchanged >= options.BatchSize) break;
            await DelayAsync(options.RequestDelay, cancellationToken);
        }

        var artists = await context.Artists
            .Include(artist => artist.Albums)
            .Where(artist => artist.CoverUrl == null || !artist.CoverUrl.StartsWith("/api/"))
            .OrderBy(artist => artist.Id)
            .ToListAsync(cancellationToken);

        foreach (var artist in artists)
        {
            if (cancellationToken.IsCancellationRequested) break;
            if (!ShouldAttempt($"artist:{artist.Id}", now, options.RetryAfter)) continue;

            var outcome = await artwork.EnsureArtistArtworkAsync(artist, false, cancellationToken);
            sweep.Add(outcome);
            if (outcome == ArtworkOutcome.Updated)
                await context.SaveChangesAsync(cancellationToken);
            if (sweep.Updated + sweep.Missing + sweep.Unchanged >= options.BatchSize) break;
            await DelayAsync(options.RequestDelay, cancellationToken);
        }

        await context.SaveChangesAsync(cancellationToken);

        logger.LogInformation(
            "Artwork backfill finished: updated {Updated}, missing {Missing}, healthy {Unchanged}.",
            sweep.Updated, sweep.Missing, sweep.Unchanged);
    }

    private bool ShouldAttempt(string key, DateTime now, TimeSpan retryAfter)
    {
        if (lastAttempts.TryGetValue(key, out var previous) && now - previous < retryAfter)
            return false;
        lastAttempts[key] = now;
        return true;
    }

    private static Task DelayAsync(TimeSpan delay, CancellationToken cancellationToken) =>
        delay <= TimeSpan.Zero ? Task.CompletedTask : Task.Delay(delay, cancellationToken);

    private sealed record BackfillOptions(
        bool Enabled,
        TimeSpan InitialDelay,
        TimeSpan Interval,
        int BatchSize,
        TimeSpan RetryAfter,
        TimeSpan RequestDelay)
    {
        public static BackfillOptions From(IConfiguration configuration)
        {
            var section = configuration.GetSection("Artwork:Backfill");
            return new BackfillOptions(
                Enabled: section.GetValue("Enabled", true),
                InitialDelay: TimeSpan.FromMinutes(section.GetValue("InitialDelayMinutes", 2)),
                Interval: TimeSpan.FromHours(section.GetValue("IntervalHours", 1)),
                BatchSize: Math.Max(1, section.GetValue("BatchSize", 400)),
                RetryAfter: TimeSpan.FromHours(section.GetValue("RetryAfterHours", 24)),
                RequestDelay: TimeSpan.FromMilliseconds(section.GetValue("RequestDelayMs", 650)));
        }
    }
}
