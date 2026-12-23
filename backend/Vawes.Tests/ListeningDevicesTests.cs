using Vawes.Services;

namespace Vawes.Tests;

public sealed class ListeningDevicesTests
{
    private sealed class ManualClock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = new(2026, 12, 23, 12, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
        public void Advance(TimeSpan by) => Now += by;
    }

    private readonly ManualClock clock = new();
    private ListeningDevices Create() => new(clock);

    [Fact]
    public void UsersNeverSeeOrReachEachOthersDevices()
    {
        var devices = Create();
        devices.Register(1, "conn-1", "shared-id", "Anna's phone", "phone");
        devices.Register(2, "conn-2", "shared-id", "Bence's laptop", "computer");
        devices.Register(2, "conn-3", "bence-phone", "Bence's phone", "phone");
        devices.Update(1, "conn-1", "song-a", 10, playing: true, ["song-a", "song-b"]);

        Assert.Equal("Anna's phone", Assert.Single(devices.List(1)).Name);
        Assert.Equal(2, devices.List(2).Count);
        Assert.DoesNotContain(devices.List(2), device => device.SongId is not null);

        Assert.Equal(["conn-1"], devices.Targets(1, "shared-id", everyTab: false));
        Assert.Equal(["conn-2"], devices.Targets(2, "shared-id", everyTab: false));
        Assert.Empty(devices.Targets(1, "bence-phone", everyTab: true));
        Assert.False(devices.Forget(1, "bence-phone"));
        // Another user's connection id is refused too.
        Assert.False(devices.Update(1, "conn-3", "song-z", 0, playing: true, null));
        Assert.Empty(devices.List(3));
    }

    [Fact]
    public void StateHasAnAge()
    {
        var devices = Create();
        devices.Register(1, "tab", "pc", "PC", "computer");
        devices.Update(1, "tab", "song-a", 12.5, playing: true, ["song-a"]);

        clock.Advance(TimeSpan.FromSeconds(4));

        var device = Assert.Single(devices.List(1));
        Assert.True(device.Online);
        Assert.True(device.Playing);
        Assert.Equal(12.5, device.Position);
        Assert.Equal(4000, device.AgeMs);
        Assert.Equal(["song-a"], device.QueueIds);
    }

    [Fact]
    public void AClosedDeviceKeepsItsPlaceForADay()
    {
        var devices = Create();
        devices.Register(1, "phone-conn", "phone", "Phone", "phone");
        devices.Update(1, "phone-conn", "song-a", 30, playing: true, ["song-a"]);
        clock.Advance(TimeSpan.FromSeconds(5));

        Assert.Equal(1, devices.Disconnect("phone-conn"));
        Assert.Null(devices.Disconnect("phone-conn"));

        clock.Advance(TimeSpan.FromHours(23));
        Assert.Empty(devices.Sweep());
        var device = Assert.Single(devices.List(1));
        Assert.False(device.Online);
        Assert.False(device.Playing);
        Assert.Equal(35, device.Position, precision: 3);
        Assert.Empty(devices.Targets(1, "phone", everyTab: true));

        clock.Advance(TimeSpan.FromHours(2));
        Assert.Equal([1], devices.Sweep());
        Assert.Empty(devices.List(1));
    }

    [Fact]
    public void TabsWithOneDeviceIdAreOneDevice()
    {
        var devices = Create();
        devices.Register(1, "tab-1", "pc", "PC", "computer");
        devices.Update(1, "tab-1", "song-a", 0, playing: true, null);
        devices.Register(1, "tab-2", "pc", "PC", "computer");

        // The silent tab doesn't overwrite the one that plays.
        Assert.False(devices.Update(1, "tab-2", "song-b", 0, playing: false, null));
        Assert.Equal("song-a", Assert.Single(devices.List(1)).SongId);
        Assert.Equal(["tab-1"], devices.Targets(1, "pc", everyTab: false));
        Assert.Equal(["tab-1", "tab-2"], devices.Targets(1, "pc", everyTab: true).Order());

        devices.Disconnect("tab-1");
        var device = Assert.Single(devices.List(1));
        Assert.True(device.Online);
        Assert.False(device.Playing);
        Assert.Equal(["tab-2"], devices.Targets(1, "pc", everyTab: false));
    }

    [Fact]
    public void InputIsLimited()
    {
        var devices = Create();
        Assert.False(devices.Register(1, "c", " ", "PC", "computer"));
        Assert.False(devices.Register(1, "c", new string('x', 65), "PC", "computer"));
        Assert.True(devices.Register(1, "c", "pc", new string('n', 200), "toaster"));

        Assert.False(devices.Update(1, "c", "song-a", double.NaN, playing: true, null));
        Assert.True(devices.Update(1, "c", "song-a", -5, playing: true, Enumerable.Range(0, 500).Select(i => $"song-{i}")));

        var device = Assert.Single(devices.List(1));
        Assert.Equal(ListeningDevices.MaxNameLength, device.Name.Length);
        Assert.Equal("computer", device.Kind);
        Assert.Equal(0, device.Position);
        Assert.Equal(ListeningDevices.MaxQueue, device.QueueIds.Count);
    }

    [Fact]
    public void TheEleventhDeviceReplacesTheOldestClosedOne()
    {
        var devices = Create();
        for (var i = 0; i < ListeningDevices.MaxPerUser; i++)
            Assert.True(devices.Register(1, $"conn-{i}", $"device-{i}", $"Device {i}", "computer"));
        Assert.False(devices.Register(1, "conn-new", "device-new", "New", "phone"));

        devices.Disconnect("conn-4");

        Assert.True(devices.Register(1, "conn-new", "device-new", "New", "phone"));
        Assert.Equal(ListeningDevices.MaxPerUser, devices.List(1).Count);
        Assert.DoesNotContain(devices.List(1), device => device.DeviceId == "device-4");
    }

    [Fact]
    public void CommandsAreChecked()
    {
        Assert.Null(ListeningDevices.Clean(null));
        Assert.Null(ListeningDevices.Clean(new DeviceCommand("explode")));
        Assert.Null(ListeningDevices.Clean(new DeviceCommand("play")));
        Assert.Equal("pause", ListeningDevices.Clean(new DeviceCommand("pause", "song-a"))?.Type);
        var play = ListeningDevices.Clean(new DeviceCommand("play", "song-a", 12, ["song-a", ""], "Phone"));
        Assert.NotNull(play);
        Assert.Equal("song-a", play.SongId);
        Assert.Equal(["song-a"], play.QueueIds!);
        Assert.Equal("Phone", play.FromName);
    }
}
