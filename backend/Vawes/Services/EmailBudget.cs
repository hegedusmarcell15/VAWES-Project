namespace Vawes.Services;

/// <summary>
/// A ceiling on confirmation emails per rolling 24 hours (Email:DailyConfirmationLimit, default 300), so a
/// flood of signups can't spend the whole Gmail quota and leave password reset emails unsent. Kept in
/// memory: a restart starts the count again, which is fine for one server.
/// </summary>
public sealed class EmailBudget(IConfiguration configuration, TimeProvider clock)
{
    private static readonly TimeSpan Window = TimeSpan.FromHours(24);
    private readonly Queue<DateTimeOffset> sent = new();
    private readonly Lock gate = new();

    private int Limit => configuration.GetValue<int?>("Email:DailyConfirmationLimit") ?? 300;

    /// <summary>Whether another confirmation email may go out right now.</summary>
    public bool HasRoom
    {
        get
        {
            lock (gate)
            {
                Trim();
                return sent.Count < Limit;
            }
        }
    }

    /// <summary>Takes one email from the budget; false when today's budget is spent.</summary>
    public bool TryTake()
    {
        lock (gate)
        {
            Trim();
            if (sent.Count >= Limit) return false;
            sent.Enqueue(clock.GetUtcNow());
            return true;
        }
    }

    private void Trim()
    {
        var cutoff = clock.GetUtcNow() - Window;
        while (sent.Count > 0 && sent.Peek() < cutoff) sent.Dequeue();
    }
}
