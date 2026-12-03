using Vawes.Services;

namespace Vawes.Tests;

public sealed class ListeningSessionsTests
{
    private sealed class ManualClock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = new(2026, 12, 3, 12, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
        public void Advance(TimeSpan by) => Now += by;
    }

    private readonly ManualClock clock = new();
    private ListeningSessions Create() => new(clock);

    [Fact]
    public void UpdateThenGetReturnsState()
    {
        var sessions = Create();
        sessions.Update(1, "song-a", 12.5, playing: true);

        var state = sessions.Get(1);

        Assert.NotNull(state);
        Assert.Equal(1, state.HostId);
        Assert.Equal("song-a", state.SongId);
        Assert.Equal(12.5, state.PositionSec);
        Assert.True(state.Playing);
        Assert.Equal(0, state.Listeners);
    }

    [Fact]
    public void GetResolvesFollowerToHost()
    {
        var sessions = Create();
        sessions.Update(1, "song-a", 0, true);
        sessions.Join(2, 1);

        Assert.Equal(1, sessions.Get(2)?.HostId);
    }

    [Fact]
    public void JoinSelfReturnsNull()
    {
        var sessions = Create();
        sessions.Update(1, "song-a", 0, true);

        Assert.Null(sessions.Join(1, 1));
        Assert.Null(sessions.FollowingHost(1));
    }

    [Fact]
    public void JoinNobodyLiveReturnsNull()
    {
        Assert.Null(Create().Join(2, 1));
    }

    [Fact]
    public void JoinFollowerFollowsTheirHost()
    {
        var sessions = Create();
        sessions.Update(1, "song-a", 0, true);
        sessions.Join(2, 1);

        var state = sessions.Join(3, 2);

        Assert.Equal(1, state?.HostId);
        Assert.Equal(1, sessions.FollowingHost(3));
        Assert.Equal(2, sessions.Get(1)?.Listeners);
    }

    [Fact]
    public void HostFollowingSomeoneMovesTheirFollowers()
    {
        var sessions = Create();
        sessions.Update(1, "song-a", 0, true);
        sessions.Update(2, "song-b", 0, true);
        sessions.Join(3, 2);

        sessions.Join(2, 1);

        Assert.Equal(1, sessions.FollowingHost(3));
        Assert.Equal(1, sessions.FollowingHost(2));
        Assert.Equal(1, sessions.Get(2)?.HostId);
        Assert.Equal(2, sessions.Get(1)?.Listeners);
    }

    [Fact]
    public void StopReturnsDroppedFollowers()
    {
        var sessions = Create();
        sessions.Update(1, "song-a", 0, true);
        sessions.Join(2, 1);
        sessions.Join(3, 1);

        var dropped = sessions.Stop(1);

        Assert.Equal([2, 3], dropped.Order());
        Assert.Null(sessions.Get(1));
        Assert.Null(sessions.FollowingHost(2));
    }

    [Fact]
    public void SilentHostExpiresAfter60s()
    {
        var sessions = Create();
        sessions.Update(1, "song-a", 0, true);
        sessions.Join(2, 1);

        clock.Advance(TimeSpan.FromSeconds(59));
        Assert.NotNull(sessions.Get(1));
        Assert.Empty(sessions.Sweep());

        clock.Advance(TimeSpan.FromSeconds(2));
        Assert.Null(sessions.Get(1));
        var ended = Assert.Single(sessions.Sweep());
        Assert.Equal(1, ended.HostId);
        Assert.Equal([2], ended.Followers);
        Assert.Null(sessions.FollowingHost(2));
    }

    [Fact]
    public void PausedHostHiddenAfter3Min()
    {
        var sessions = Create();
        sessions.Update(1, "song-a", 30, playing: false);

        // Paused heartbeats keep the session alive, but a long pause hides the card.
        for (var i = 0; i < 11; i++)
        {
            clock.Advance(TimeSpan.FromSeconds(15));
            sessions.Update(1, "song-a", 30, playing: false);
        }
        Assert.NotNull(sessions.Get(1));

        clock.Advance(TimeSpan.FromSeconds(15));
        sessions.Update(1, "song-a", 30, playing: false);
        Assert.Null(sessions.Get(1));
        Assert.Empty(sessions.Sweep());

        // Resuming brings it back.
        sessions.Update(1, "song-a", 30, playing: true);
        Assert.NotNull(sessions.Get(1));
    }

    [Fact]
    public void UpdateWhileFollowingLeaves()
    {
        var sessions = Create();
        sessions.Update(1, "song-a", 0, true);
        sessions.Join(2, 1);

        sessions.Update(2, "song-z", 0, true);

        Assert.Null(sessions.FollowingHost(2));
        Assert.Equal(0, sessions.Get(1)?.Listeners);
        Assert.Equal(2, sessions.Get(2)?.HostId);
    }

    [Fact]
    public void PositionIsProjectedToNowWhilePlaying()
    {
        var sessions = Create();
        sessions.Update(1, "song-a", 10, playing: true);
        sessions.Update(2, "song-b", 10, playing: false);

        clock.Advance(TimeSpan.FromSeconds(5));

        Assert.Equal(15, sessions.Get(1)!.PositionSec, precision: 3);
        Assert.Equal(10, sessions.Get(2)!.PositionSec, precision: 3);
    }

    [Fact]
    public void LeaveReturnsHost()
    {
        var sessions = Create();
        sessions.Update(1, "song-a", 0, true);
        sessions.Join(2, 1);

        Assert.Equal(1, sessions.Leave(2));
        Assert.Null(sessions.Leave(2));
        Assert.Empty(sessions.Followers(1));
    }
}
