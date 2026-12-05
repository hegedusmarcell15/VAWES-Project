using Microsoft.EntityFrameworkCore;
using Vawes.Models;

namespace Vawes.Services;

/// <summary>Every hour, deletes accounts that signed up but never typed their code within 24 hours.</summary>
public sealed class UnconfirmedAccountSweeper(IServiceScopeFactory scopes, ILogger<UnconfirmedAccountSweeper> logger)
    : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromHours(1);

    public static async Task<int> SweepAsync(VaweContext context, DateTime now)
    {
        var cutoff = now - ConfirmationCodes.UnconfirmedLifetime;
        var stale = await context.Users
            .Where(user => !user.EmailConfirmed && user.CreatedAt < cutoff)
            .ToListAsync();
        if (stale.Count == 0) return 0;
        context.Users.RemoveRange(stale);
        await context.SaveChangesAsync();
        return stale.Count;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(Interval);
        // First sweep after an hour, then hourly; nothing becomes stale sooner than 24 hours anyway.
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                using var scope = scopes.CreateScope();
                var context = scope.ServiceProvider.GetRequiredService<VaweContext>();
                var deleted = await SweepAsync(context, DateTime.UtcNow);
                if (deleted > 0) logger.LogInformation("Deleted {Count} unconfirmed account(s).", deleted);
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                logger.LogError(exception, "Sweeping unconfirmed accounts failed.");
            }
        }
    }
}
