using System.Collections.Concurrent;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Vawes.Models;
using Vawes.Services;

namespace Vawes.Hubs;

/// <summary>
/// Live "Listening now" + "Listen along".
///
/// Server -> client messages:
///   State(subjectId, state|null)  to everyone watching subjectId's profile (group "live:{id}")
///   Following(state)              to every tab of each follower of the host
///   Listeners(count)              to every tab of the host
///   FollowEnded(hostId, byHost)   to every tab of a follower who stopped following
/// </summary>
[Authorize]
public sealed class ListeningHub(ListeningSessions sessions, ListeningNotifier notifier, VaweContext db) : Hub
{
    private const int MaxSongIdLength = 100;

    private int UserId => int.Parse(Context.User!.FindFirstValue(ClaimTypes.NameIdentifier)!);

    public override Task OnConnectedAsync()
    {
        notifier.Connected(UserId);
        return base.OnConnectedAsync();
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        // Followers stop following once their last tab is gone. Hosts get a grace
        // period instead (the sweeper), so a page refresh doesn't drop their followers.
        if (notifier.Disconnected(UserId) && sessions.Leave(UserId) is { } hostId)
        {
            await notifier.BroadcastHost(hostId);
        }
        await base.OnDisconnectedAsync(exception);
    }

    /// <summary>The caller's own playback: on song change, play/pause, seek, and every 15 s.</summary>
    public async Task Update(string songId, double positionSec, bool playing)
    {
        if (string.IsNullOrWhiteSpace(songId) || songId.Length > MaxSongIdLength || !double.IsFinite(positionSec))
            throw new HubException("Invalid playback state.");

        var userId = UserId;
        var sharing = await db.Users.AsNoTracking().Where(u => u.Id == userId)
            .Select(u => (bool?)u.ShareListening).SingleOrDefaultAsync();
        if (sharing != true)
        {
            await notifier.Ended(userId, sessions.Stop(userId));
            return;
        }

        var leftHost = sessions.FollowingHost(userId);
        sessions.Update(userId, songId, positionSec, playing);
        if (leftHost is { } previous)
        {
            await notifier.FollowEnded([userId], previous, byHost: false);
            await notifier.BroadcastHost(previous);
        }
        await notifier.BroadcastHost(userId);
    }

    /// <summary>The caller stopped playing entirely (signed out, closed the player).</summary>
    public Task Stop() => notifier.Ended(UserId, sessions.Stop(UserId));

    /// <summary>
    /// Starts listening along with <paramref name="targetId"/>. Friends only (you must follow each
    /// other, including with whoever they are following). Returns null if there's nothing to join.
    /// </summary>
    public async Task<ListeningState?> Join(int targetId)
    {
        var userId = UserId;
        var hostId = sessions.Get(targetId)?.HostId ?? targetId;
        if (!await Friends.AreFriendsAsync(db, userId, targetId) || !await Friends.AreFriendsAsync(db, userId, hostId))
            return null;

        var previousHost = sessions.FollowingHost(userId);
        var state = sessions.Join(userId, targetId);
        if (state is null) return null;

        if (previousHost is { } previous && previous != state.HostId) await notifier.BroadcastHost(previous);
        await notifier.BroadcastHost(state.HostId);
        return state;
    }

    public async Task Leave()
    {
        var userId = UserId;
        if (sessions.Leave(userId) is not { } hostId) return;
        await notifier.FollowEnded([userId], hostId, byHost: false);
        await notifier.BroadcastHost(hostId);
        await notifier.BroadcastSubject(userId);
    }

    /// <summary>Subscribes this tab to a profile's live card (yourself or a friend). Returns the current state.</summary>
    public async Task<ListeningState?> Watch(int subjectId)
    {
        if (subjectId != UserId && !await Friends.AreFriendsAsync(db, UserId, subjectId)) return null;
        await Groups.AddToGroupAsync(Context.ConnectionId, ListeningNotifier.Group(subjectId));
        return sessions.Get(subjectId);
    }

    public Task Unwatch(int subjectId) =>
        Groups.RemoveFromGroupAsync(Context.ConnectionId, ListeningNotifier.Group(subjectId));
}

/// <summary>Sends listening updates; shared by the hub, the sweeper and the profile controller.</summary>
public sealed class ListeningNotifier(IHubContext<ListeningHub> hub, ListeningSessions sessions)
{
    private readonly ConcurrentDictionary<int, int> connections = new();

    public static string Group(int subjectId) => $"live:{subjectId}";

    public void Connected(int userId) => connections.AddOrUpdate(userId, 1, (_, count) => count + 1);

    /// <summary>Returns true when this was the user's last open connection.</summary>
    public bool Disconnected(int userId)
    {
        var remaining = connections.AddOrUpdate(userId, 0, (_, count) => Math.Max(0, count - 1));
        if (remaining > 0) return false;
        connections.TryRemove(new KeyValuePair<int, int>(userId, 0));
        return true;
    }

    /// <summary>Pushes the host's current state to watchers, followers, and the host's listener count.</summary>
    public async Task BroadcastHost(int hostId)
    {
        var state = sessions.Get(hostId);
        var followers = sessions.Followers(hostId);
        await hub.Clients.Group(Group(hostId)).SendAsync("State", hostId, state);
        foreach (var followerId in followers)
            await hub.Clients.Group(Group(followerId)).SendAsync("State", followerId, state);
        if (followers.Count > 0)
            await hub.Clients.Users(followers.Select(id => id.ToString()).ToList()).SendAsync("Following", state);
        await hub.Clients.User(hostId.ToString()).SendAsync("Listeners", followers.Count);
    }

    public Task BroadcastSubject(int subjectId) =>
        hub.Clients.Group(Group(subjectId)).SendAsync("State", subjectId, sessions.Get(subjectId));

    /// <summary>A host stopped: clear their card and tell their followers.</summary>
    public async Task Ended(int hostId, IReadOnlyList<int> droppedFollowers)
    {
        await hub.Clients.Group(Group(hostId)).SendAsync("State", hostId, null);
        await hub.Clients.User(hostId.ToString()).SendAsync("Listeners", 0);
        foreach (var followerId in droppedFollowers)
            await hub.Clients.Group(Group(followerId)).SendAsync("State", followerId, null);
        await FollowEnded(droppedFollowers, hostId, byHost: true);
    }

    public Task FollowEnded(IReadOnlyList<int> followers, int hostId, bool byHost) =>
        followers.Count == 0
            ? Task.CompletedTask
            : hub.Clients.Users(followers.Select(id => id.ToString()).ToList()).SendAsync("FollowEnded", hostId, byHost);
}

/// <summary>Ends sessions whose host went silent (closed the tab, lost connection).</summary>
public sealed class ListeningSweeper(ListeningSessions sessions, ListeningNotifier notifier, ILogger<ListeningSweeper> logger)
    : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(15));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                foreach (var ended in sessions.Sweep())
                    await notifier.Ended(ended.HostId, ended.Followers);
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                logger.LogWarning(exception, "Listening sweep failed.");
            }
        }
    }
}
