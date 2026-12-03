namespace Vawes.Services;

/// <summary>What a host is playing, as seen by followers and profile visitors.</summary>
/// <param name="PositionSec">Position at <paramref name="UpdatedAt"/>; clients add the elapsed time while playing.</param>
public sealed record ListeningState(
    int HostId,
    string SongId,
    double PositionSec,
    bool Playing,
    DateTimeOffset UpdatedAt,
    int Listeners);

/// <summary>A host that went away, and the followers who were listening along.</summary>
public sealed record EndedSession(int HostId, IReadOnlyList<int> Followers);

/// <summary>
/// In-memory "Listening now" state: who is playing what, and who follows whom.
/// Nothing here is persisted; an API restart simply clears it. Thread-safe.
/// </summary>
public sealed class ListeningSessions(TimeProvider clock)
{
    /// <summary>No update for this long means the host closed the app.</summary>
    public static readonly TimeSpan SilentTimeout = TimeSpan.FromSeconds(60);

    /// <summary>Paused this long and the profile card is hidden (the session stays joinable once resumed).</summary>
    public static readonly TimeSpan PausedTimeout = TimeSpan.FromMinutes(3);

    private sealed class Host
    {
        public required string SongId;
        public double PositionSec;
        public bool Playing;
        public DateTimeOffset UpdatedAt;
        public DateTimeOffset LastSeen;
        public DateTimeOffset? PausedSince;
        public readonly HashSet<int> Followers = [];
    }

    private readonly object gate = new();
    private readonly Dictionary<int, Host> hosts = [];
    private readonly Dictionary<int, int> following = []; // follower -> host

    /// <summary>Records the user's own playback. Playing something yourself ends any following.</summary>
    public ListeningState Update(int userId, string songId, double positionSec, bool playing)
    {
        lock (gate)
        {
            LeaveLocked(userId);
            var now = clock.GetUtcNow();
            if (!hosts.TryGetValue(userId, out var host))
            {
                host = new Host { SongId = songId };
                hosts[userId] = host;
            }

            if (playing) host.PausedSince = null;
            else if (host.Playing || host.PausedSince is null || host.SongId != songId) host.PausedSince = now;

            host.SongId = songId;
            host.PositionSec = Math.Max(0, positionSec);
            host.Playing = playing;
            host.UpdatedAt = now;
            host.LastSeen = now;
            return ToState(userId, host);
        }
    }

    /// <summary>Ends the user's session. Returns the followers who were dropped.</summary>
    public IReadOnlyList<int> Stop(int hostId)
    {
        lock (gate) return StopLocked(hostId);
    }

    /// <summary>The live state shown for <paramref name="subjectId"/>: their own, or their host's while following.</summary>
    public ListeningState? Get(int subjectId)
    {
        lock (gate)
        {
            var hostId = following.TryGetValue(subjectId, out var h) ? h : subjectId;
            return VisibleLocked(hostId);
        }
    }

    /// <summary>
    /// Starts following <paramref name="targetId"/> (or whoever they follow). Returns null if
    /// that is yourself or nothing is live. Your own session ends and your followers move along.
    /// </summary>
    public ListeningState? Join(int followerId, int targetId)
    {
        lock (gate)
        {
            var hostId = following.TryGetValue(targetId, out var h) ? h : targetId;
            if (hostId == followerId) return null;
            var state = VisibleLocked(hostId);
            if (state is null) return null;

            LeaveLocked(followerId);
            var moved = StopLocked(followerId);
            var host = hosts[hostId];
            foreach (var id in moved.Append(followerId))
            {
                following[id] = hostId;
                host.Followers.Add(id);
            }
            return ToState(hostId, host);
        }
    }

    /// <summary>Stops following. Returns the host that was left, if any.</summary>
    public int? Leave(int followerId)
    {
        lock (gate) return LeaveLocked(followerId);
    }

    public int? FollowingHost(int userId)
    {
        lock (gate) return following.TryGetValue(userId, out var hostId) ? hostId : null;
    }

    public IReadOnlyList<int> Followers(int hostId)
    {
        lock (gate) return hosts.TryGetValue(hostId, out var host) ? [.. host.Followers] : [];
    }

    /// <summary>Removes hosts that went silent and returns them with their dropped followers.</summary>
    public IReadOnlyList<EndedSession> Sweep()
    {
        lock (gate)
        {
            var now = clock.GetUtcNow();
            var silent = hosts.Where(pair => now - pair.Value.LastSeen > SilentTimeout).Select(pair => pair.Key).ToList();
            return [.. silent.Select(hostId => new EndedSession(hostId, StopLocked(hostId)))];
        }
    }

    private ListeningState? VisibleLocked(int hostId)
    {
        if (!hosts.TryGetValue(hostId, out var host)) return null;
        var now = clock.GetUtcNow();
        if (now - host.LastSeen > SilentTimeout) return null;
        if (host.PausedSince is { } since && now - since >= PausedTimeout) return null;
        return ToState(hostId, host);
    }

    private IReadOnlyList<int> StopLocked(int hostId)
    {
        if (!hosts.Remove(hostId, out var host)) return [];
        foreach (var id in host.Followers) following.Remove(id);
        return [.. host.Followers];
    }

    private int? LeaveLocked(int followerId)
    {
        if (!following.Remove(followerId, out var hostId)) return null;
        if (hosts.TryGetValue(hostId, out var host)) host.Followers.Remove(followerId);
        return hostId;
    }

    /// <summary>
    /// Projects the position to "now" so clients never compare their clock with the server's:
    /// they add only the time since they received the message.
    /// </summary>
    private ListeningState ToState(int hostId, Host host)
    {
        var now = clock.GetUtcNow();
        var position = host.Playing ? host.PositionSec + (now - host.UpdatedAt).TotalSeconds : host.PositionSec;
        return new(hostId, host.SongId, position, host.Playing, now, host.Followers.Count);
    }
}
