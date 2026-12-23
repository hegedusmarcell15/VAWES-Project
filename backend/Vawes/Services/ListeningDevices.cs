namespace Vawes.Services;

/// <summary>One of a user's own devices, as their other devices see it.</summary>
/// <param name="AgeMs">Milliseconds since the device reported this state; clients add it while playing.</param>
public sealed record DeviceInfo(
    string DeviceId,
    string Name,
    string Kind,
    bool Online,
    string? SongId,
    double Position,
    bool Playing,
    IReadOnlyList<string> QueueIds,
    long AgeMs);

/// <summary>"play" (with a song, position and queue) or "pause", sent from one device to another.</summary>
public sealed record DeviceCommand(
    string? Type,
    string? SongId = null,
    double? Position = null,
    IReadOnlyList<string>? QueueIds = null,
    string? FromName = null);

/// <summary>
/// In-memory list of every user's own devices and what they last played. Everything is looked up
/// through the user id, so nobody can reach another user's device. Thread-safe.
/// </summary>
public sealed class ListeningDevices(TimeProvider clock)
{
    public const int MaxPerUser = 10;
    public const int MaxQueue = 200;
    public const int MaxDeviceIdLength = 64;
    public const int MaxNameLength = 40;
    public const int MaxSongIdLength = 255;
    private const double MaxPositionSec = 24 * 60 * 60;

    /// <summary>A closed device stays in the list this long, so you can continue where it stopped.</summary>
    public static readonly TimeSpan OfflineMemory = TimeSpan.FromHours(24);

    private sealed class Device
    {
        public required string Id;
        public string Name = "";
        public string Kind = "";
        public string? SongId;
        public double Position;
        public bool Playing;
        public IReadOnlyList<string> QueueIds = [];
        public DateTimeOffset UpdatedAt;
        public DateTimeOffset LastSeen;

        // Several browser tabs share one device id. Active is the tab that plays, or was used last.
        public readonly HashSet<string> Connections = [];
        public string? Active;
    }

    private readonly object gate = new();
    private readonly Dictionary<int, Dictionary<string, Device>> users = [];
    private readonly Dictionary<string, (int UserId, string DeviceId)> connections = [];

    public static bool IsValidDeviceId(string? deviceId) =>
        !string.IsNullOrWhiteSpace(deviceId) && deviceId.Length <= MaxDeviceIdLength;

    public static bool IsValidSongId(string? songId) =>
        !string.IsNullOrWhiteSpace(songId) && songId.Length <= MaxSongIdLength;

    /// <summary>Turns a received command into a clean one, or null when it makes no sense.</summary>
    public static DeviceCommand? Clean(DeviceCommand? command)
    {
        if (command is null) return null;
        if (command.Type == "pause") return new DeviceCommand("pause");
        var position = command.Position ?? 0;
        if (command.Type != "play" || !IsValidSongId(command.SongId) || !double.IsFinite(position)) return null;
        return new DeviceCommand("play", command.SongId, CleanPosition(position), CleanQueue(command.QueueIds), CleanName(command.FromName));
    }

    /// <summary>
    /// Ties a connection to one of the user's devices. Returns false when the id is not usable, or
    /// when the user already has the maximum number of devices and all of them are online.
    /// </summary>
    public bool Register(int userId, string connectionId, string? deviceId, string? name, string? kind)
    {
        if (deviceId is null || !IsValidDeviceId(deviceId)) return false;
        lock (gate)
        {
            DetachLocked(connectionId);
            var now = clock.GetUtcNow();
            if (!users.TryGetValue(userId, out var devices))
            {
                devices = [];
                users[userId] = devices;
            }
            if (!devices.TryGetValue(deviceId, out var device))
            {
                if (devices.Count >= MaxPerUser)
                {
                    var oldest = devices.Values.Where(item => item.Connections.Count == 0).MinBy(item => item.LastSeen);
                    if (oldest is null) return false;
                    devices.Remove(oldest.Id);
                }
                device = new Device { Id = deviceId, UpdatedAt = now };
                devices[deviceId] = device;
            }

            device.Name = CleanName(name);
            device.Kind = kind == "phone" ? "phone" : "computer";
            device.LastSeen = now;
            device.Connections.Add(connectionId);
            if (!device.Playing || device.Active is null) device.Active = connectionId;
            connections[connectionId] = (userId, deviceId);
            return true;
        }
    }

    /// <summary>Stores what the connection's device plays. Returns false when nothing was changed.</summary>
    public bool Update(int userId, string connectionId, string? songId, double position, bool playing, IEnumerable<string>? queueIds)
    {
        if (!double.IsFinite(position)) return false;
        lock (gate)
        {
            if (!connections.TryGetValue(connectionId, out var owner) || owner.UserId != userId) return false;
            var device = users[userId][owner.DeviceId];
            // A silent second tab must not overwrite the tab that is playing.
            if (!playing && device.Playing && device.Active != connectionId) return false;

            var now = clock.GetUtcNow();
            // Reporting the same paused song again, for example after a reconnect, does not make it newer.
            var samePause = !playing && !device.Playing && device.SongId == songId
                && Math.Abs(device.Position - CleanPosition(position)) < 1;
            device.SongId = IsValidSongId(songId) ? songId : null;
            device.Position = CleanPosition(position);
            device.Playing = playing && device.SongId is not null;
            device.QueueIds = CleanQueue(queueIds);
            if (!samePause) device.UpdatedAt = now;
            device.LastSeen = now;
            device.Active = connectionId;
            return true;
        }
    }

    /// <summary>A connection closed. Returns its user when it belonged to a device.</summary>
    public int? Disconnect(string connectionId)
    {
        lock (gate) return DetachLocked(connectionId);
    }

    public bool Forget(int userId, string? deviceId)
    {
        if (deviceId is null) return false;
        lock (gate)
        {
            if (!users.TryGetValue(userId, out var devices) || !devices.Remove(deviceId, out var device)) return false;
            foreach (var connectionId in device.Connections) connections.Remove(connectionId);
            if (devices.Count == 0) users.Remove(userId);
            return true;
        }
    }

    /// <summary>
    /// The connections a command for one of the user's own devices goes to; empty when it is not theirs
    /// or offline. Music starts in one tab only, pausing reaches all of them.
    /// </summary>
    public IReadOnlyList<string> Targets(int userId, string? deviceId, bool everyTab)
    {
        if (deviceId is null) return [];
        lock (gate)
        {
            if (!users.TryGetValue(userId, out var devices) || !devices.TryGetValue(deviceId, out var device)) return [];
            if (everyTab || device.Active is null) return [.. device.Connections];
            return [device.Active];
        }
    }

    public IReadOnlyList<DeviceInfo> List(int userId)
    {
        lock (gate)
        {
            if (!users.TryGetValue(userId, out var devices)) return [];
            var now = clock.GetUtcNow();
            return devices.Values
                .OrderByDescending(device => device.Connections.Count > 0)
                .ThenBy(device => device.Name, StringComparer.Ordinal)
                .ThenBy(device => device.Id, StringComparer.Ordinal)
                .Select(device => new DeviceInfo(
                    device.Id,
                    device.Name,
                    device.Kind,
                    device.Connections.Count > 0,
                    device.SongId,
                    device.Position,
                    device.Playing,
                    device.QueueIds,
                    Math.Max(0, (long)(now - device.UpdatedAt).TotalMilliseconds)))
                .ToList();
        }
    }

    /// <summary>Forgets devices that have been offline too long. Returns the users whose list changed.</summary>
    public IReadOnlyList<int> Sweep()
    {
        lock (gate)
        {
            var now = clock.GetUtcNow();
            var changed = new List<int>();
            foreach (var (userId, devices) in users.ToList())
            {
                var expired = devices.Values
                    .Where(device => device.Connections.Count == 0 && now - device.LastSeen > OfflineMemory)
                    .ToList();
                if (expired.Count == 0) continue;
                foreach (var device in expired) devices.Remove(device.Id);
                if (devices.Count == 0) users.Remove(userId);
                changed.Add(userId);
            }
            return changed;
        }
    }

    private int? DetachLocked(string connectionId)
    {
        if (!connections.Remove(connectionId, out var owner)) return null;
        var device = users[owner.UserId][owner.DeviceId];
        device.Connections.Remove(connectionId);
        var now = clock.GetUtcNow();
        device.LastSeen = now;
        if (device.Active == connectionId)
        {
            // The music stopped with this tab: remember where, instead of letting it run on.
            if (device.Playing)
            {
                device.Position = CleanPosition(device.Position + (now - device.UpdatedAt).TotalSeconds);
                device.Playing = false;
                device.UpdatedAt = now;
            }
            device.Active = device.Connections.FirstOrDefault();
        }
        return owner.UserId;
    }

    private static double CleanPosition(double position) => Math.Clamp(position, 0, MaxPositionSec);

    private static List<string> CleanQueue(IEnumerable<string>? queueIds) =>
        (queueIds ?? []).Where(IsValidSongId).Take(MaxQueue).ToList();

    private static string CleanName(string? name)
    {
        var clean = new string((name ?? "").Where(character => !char.IsControl(character)).ToArray()).Trim();
        return clean.Length <= MaxNameLength ? clean : clean[..MaxNameLength].TrimEnd();
    }
}
