using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Vawes.DTOs;
using Vawes.Models;
using Vawes.Services;

namespace Vawes.Controllers;

/// <summary>
/// Public, searchable user profiles ("Spotify-style"), with banner/avatar,
/// bio, follow/unfollow + follower/following counts, and public playlists.
/// Profiles are NOT tied to anything secret; avatar/banner are self-hosted.
/// Artists are separate (Vawes.Models.Artist) and need no user/email.
/// </summary>
[ApiController]
[Route("api/profiles")]
public sealed class ProfileController(
    VaweContext context,
    CoverImageStore coverImageStore,
    MusicStorage musicStorage,
    ListeningSessions listeningSessions,
    Vawes.Hubs.ListeningNotifier listeningNotifier) : ControllerBase
{
    private const long MaxCoverImageBytes = 5 * 1024 * 1024;
    private const int MaxListeningPrefsBytes = 64 * 1024;
    private static readonly HashSet<string> AllowedCoverExtensions =
        new(StringComparer.OrdinalIgnoreCase) { ".png", ".jpg", ".jpeg", ".webp", ".gif" };

    // ---- Search + read ----

    [HttpGet]
    public async Task<IActionResult> Search(
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 24,
        CancellationToken cancellationToken = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);
        var query = context.Users.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(user => user.Username.Contains(term));
        }
        var total = await query.CountAsync(cancellationToken);
        var users = await query.OrderBy(user => user.Username)
            .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(cancellationToken);

        var viewerId = CurrentUserId();
        var items = await MapSummariesAsync(users, viewerId, cancellationToken);

        return Ok(new PageResult<UserProfileSummary>(items, page, pageSize, total));
    }

    [HttpGet("{id}")]
    public async Task<IActionResult> Get(string id, CancellationToken cancellationToken)
    {
        var user = await FindUserAsync(id, cancellationToken);
        if (user is null) return NotFound();
        var viewerId = CurrentUserId();

        var publicPlaylists = await context.Playlists.AsNoTracking()
            .Include(playlist => playlist.Songs)
            .Where(playlist => playlist.UserId == user.Id &&
                playlist.Type == "mine" && playlist.IsPublic)
            .OrderBy(playlist => playlist.Id)
            .ToListAsync(cancellationToken);

        var playlistResponses = new List<PlaylistResponse>(publicPlaylists.Count);
        foreach (var playlist in publicPlaylists)
        {
            var ordered = await context.PlaylistSongs.AsNoTracking()
                .Where(link => link.PlaylistId == playlist.Id)
                .OrderBy(link => link.Position).ThenBy(link => link.SongId)
                .Select(link => link.Song.Slug ?? link.SongId.ToString())
                .ToArrayAsync(cancellationToken);
            playlistResponses.Add(MapPlaylist(playlist, ordered));
        }

        var followers = await context.Follows.CountAsync(f => f.FolloweeId == user.Id, cancellationToken);
        var following = await context.Follows.CountAsync(f => f.FollowerId == user.Id, cancellationToken);
        var isFollowing = viewerId.HasValue &&
            await context.Follows.AnyAsync(f => f.FollowerId == viewerId.Value && f.FolloweeId == user.Id, cancellationToken);
        var followsYou = viewerId.HasValue && viewerId.Value != user.Id &&
            await context.Follows.AnyAsync(f => f.FollowerId == user.Id && f.FolloweeId == viewerId.Value, cancellationToken);
        var earlierAccounts = await context.Users.CountAsync(u => u.Id < user.Id, cancellationToken);
        var tags = ProfileTags.For(new ProfileTags.Facts(
            user.IsOwner,
            user.IsAdmin,
            ProfileTags.ParseGiven(user.GivenTags),
            earlierAccounts,
            user.CreatedAt,
            followers,
            publicPlaylists.Count,
            user.PlayCount), DateTime.UtcNow);

        return Ok(new UserProfile(
            user.Id,
            user.Username,
            user.AvatarUrl,
            user.CoverUrl,
            user.Bio,
            user.CreatedAt,
            followers,
            following,
            isFollowing,
            viewerId == user.Id,
            publicPlaylists.Count,
            playlistResponses,
            user.IsOwner,
            ProfileStyleCatalog.Read(user.ProfileStyle),
            FollowsYou: followsYou,
            IsFriend: isFollowing && followsYou,
            Tags: tags));
    }

    /// <summary>People you follow who follow you back.</summary>
    [HttpGet("me/friends")]
    [Authorize]
    public async Task<IActionResult> MyFriends(CancellationToken cancellationToken)
    {
        var viewerId = CurrentUserId();
        if (viewerId is null) return Unauthorized();
        var ids = await Friends.FriendIdsAsync(context, viewerId.Value, cancellationToken);
        var users = await context.Users.AsNoTracking().Where(u => ids.Contains(u.Id)).OrderBy(u => u.Username).ToListAsync(cancellationToken);
        return Ok(await MapSummariesAsync(users, viewerId, cancellationToken));
    }

    [HttpGet("{id}/followers")]
    public async Task<IActionResult> Followers(string id, CancellationToken cancellationToken) =>
        await FollowListAsync(id, followerSide: true, cancellationToken);

    [HttpGet("{id}/following")]
    public async Task<IActionResult> Following(string id, CancellationToken cancellationToken) =>
        await FollowListAsync(id, followerSide: false, cancellationToken);

    // ---- Edit own profile ----

    [HttpPut("me")]
    [Authorize]
    public async Task<IActionResult> UpdateMe([FromBody] UpdateProfileRequest request, CancellationToken cancellationToken)
    {
        var userId = CurrentUserId();
        if (userId is null) return Unauthorized();
        var user = await context.Users.FirstOrDefaultAsync(u => u.Id == userId.Value, cancellationToken);
        if (user is null) return NotFound();

        if (request.Bio is { Length: > 500 }) return BadRequest(new ProblemDetails { Title = "Bio is too long." });

        if (request.Bio is not null)
            user.Bio = string.IsNullOrWhiteSpace(request.Bio) ? null : request.Bio.Trim();

        if (request.Style is not null)
            user.ProfileStyle = ProfileStyleCatalog.Serialize(ProfileStyleCatalog.Sanitize(request.Style));

        // Avatar / banner accept a cleared value, an already self-hosted path,
        // or an external image URL which is ingested + self-hosted.
        var avatarResult = await ApplyImageAsync(user, request.AvatarUrl, request.ClearAvatar, "avatar",
            v => user.AvatarUrl = v, cancellationToken);
        if (avatarResult is not null) return avatarResult;
        var bannerResult = await ApplyImageAsync(user, request.CoverUrl, request.ClearCover, "banner",
            v => user.CoverUrl = v, cancellationToken);
        if (bannerResult is not null) return bannerResult;

        if (request.ShareListening is { } share) user.ShareListening = share;

        await context.SaveChangesAsync(cancellationToken);

        // Turning sharing off hides the card and drops anyone listening along right away.
        if (request.ShareListening == false)
            await listeningNotifier.Ended(user.Id, listeningSessions.Stop(user.Id));

        return await Get(user.Id.ToString(), cancellationToken);
    }

    // ---- Own listening choices (blocked songs, trims...) ----

    [HttpGet("me/listening-prefs")]
    [Authorize]
    public async Task<IActionResult> GetListeningPrefs(CancellationToken cancellationToken)
    {
        var userId = CurrentUserId();
        if (userId is null) return Unauthorized();
        var saved = await context.ListeningPrefs.AsNoTracking()
            .FirstOrDefaultAsync(item => item.UserId == userId.Value, cancellationToken);
        JsonElement? prefs = null;
        if (saved is not null) prefs = JsonSerializer.Deserialize<JsonElement>(saved.Prefs);
        return Ok(new { prefs });
    }

    [HttpPut("me/listening-prefs")]
    [Authorize]
    [RequestSizeLimit(MaxListeningPrefsBytes * 2)]
    public async Task<IActionResult> SaveListeningPrefs([FromBody] JsonElement prefs, CancellationToken cancellationToken)
    {
        var userId = CurrentUserId();
        if (userId is null) return Unauthorized();
        if (prefs.ValueKind != JsonValueKind.Object)
            return BadRequest(new ProblemDetails { Title = "Listening preferences must be a JSON object." });
        var json = prefs.GetRawText();
        if (Encoding.UTF8.GetByteCount(json) > MaxListeningPrefsBytes)
            return BadRequest(new ProblemDetails { Title = "Listening preferences are too large." });
        // A cookie can outlive its account.
        if (!await context.Users.AnyAsync(user => user.Id == userId.Value, cancellationToken)) return NotFound();

        var saved = await context.ListeningPrefs
            .FirstOrDefaultAsync(item => item.UserId == userId.Value, cancellationToken);
        if (saved is null)
        {
            saved = new ListeningPrefs { UserId = userId.Value };
            context.ListeningPrefs.Add(saved);
        }
        saved.Prefs = json;
        saved.UpdatedAt = DateTime.UtcNow;
        await context.SaveChangesAsync(cancellationToken);
        return Ok(new { prefs });
    }

    [HttpPost("me/avatar")]
    [Authorize]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxCoverImageBytes + 1024 * 16)]
    [RequestSizeLimit(MaxCoverImageBytes + 1024 * 16)]
    public Task<IActionResult> UploadAvatar(IFormFile? file, CancellationToken cancellationToken) =>
        UploadCoverAsync("avatar", v => SetAvatar(cancellationToken, v), file, cancellationToken);

    [HttpPost("me/banner")]
    [Authorize]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxCoverImageBytes + 1024 * 16)]
    [RequestSizeLimit(MaxCoverImageBytes + 1024 * 16)]
    public Task<IActionResult> UploadBanner(IFormFile? file, CancellationToken cancellationToken) =>
        UploadCoverAsync("banner", v => SetBanner(cancellationToken, v), file, cancellationToken);

    // ---- Follow ----

    [HttpPost("{id}/follow")]
    [Authorize]
    public async Task<IActionResult> Follow(string id, CancellationToken cancellationToken)
    {
        var viewerId = CurrentUserId();
        if (viewerId is null) return Unauthorized();
        var target = await FindUserAsync(id, cancellationToken);
        if (target is null) return NotFound();
        if (target.Id == viewerId.Value)
            return BadRequest(new ProblemDetails { Title = "You can't follow yourself." });

        var exists = await context.Follows
            .AnyAsync(f => f.FollowerId == viewerId.Value && f.FolloweeId == target.Id, cancellationToken);
        if (!exists)
        {
            context.Follows.Add(new Follow { FollowerId = viewerId.Value, FolloweeId = target.Id, CreatedAt = DateTime.UtcNow });
            await context.SaveChangesAsync(cancellationToken);
        }
        var followers = await context.Follows.CountAsync(f => f.FolloweeId == target.Id, cancellationToken);
        return Ok(new { followed = true, followers });
    }

    [HttpDelete("{id}/follow")]
    [Authorize]
    public async Task<IActionResult> Unfollow(string id, CancellationToken cancellationToken)
    {
        var viewerId = CurrentUserId();
        if (viewerId is null) return Unauthorized();
        var target = await FindUserAsync(id, cancellationToken);
        if (target is null) return NotFound();

        var link = await context.Follows
            .FirstOrDefaultAsync(f => f.FollowerId == viewerId.Value && f.FolloweeId == target.Id, cancellationToken);
        if (link is not null)
        {
            context.Follows.Remove(link);
            await context.SaveChangesAsync(cancellationToken);
        }
        var followers = await context.Follows.CountAsync(f => f.FolloweeId == target.Id, cancellationToken);
        return Ok(new { followed = false, followers });
    }

    // ---- Self-hosted avatar / banner serving ----

    [HttpGet("{id:int}/avatar")]
    public IActionResult Avatar(int id) => ServeUserImage(id, "avatar");

    [HttpGet("{id:int}/banner")]
    public IActionResult Banner(int id) => ServeUserImage(id, "banner");

    // ---- helpers ----

    private IActionResult ServeUserImage(int id, string kind)
    {
        if (!musicStorage.TryResolveUserCoverPath(id, kind, out var filePath, out var contentType) ||
            !System.IO.File.Exists(filePath))
            return NotFound();
        Response.Headers["Cache-Control"] = "no-cache, must-revalidate";
        Response.Headers["Access-Control-Allow-Origin"] = "*";
        return PhysicalFile(filePath, contentType);
    }

    private async Task<IActionResult?> ApplyImageAsync(
        User user, string? url, bool? clear, string kind, Action<string?> set, CancellationToken cancellationToken)
    {
        if (clear == true) { set(null); return null; }
        if (url is null) return null; // not provided
        var value = url.Trim();
        if (value.Length == 0) { set(null); return null; }
        if (value.Length > 500) return BadRequest(new ProblemDetails { Title = "Image URL is too long." });
        if (CoverImageStore.IsSelfHosted(value) || value.StartsWith("/api/", StringComparison.OrdinalIgnoreCase))
        { set(value); return null; }
        if (!CoverImageStore.IsValidHttpUrl(value))
            return BadRequest(new ProblemDetails { Title = "Enter a valid HTTP(S) image URL." });
        var ingested = await coverImageStore.IngestUserCoverAsync(user.Id, kind, value, cancellationToken);
        if (string.IsNullOrWhiteSpace(ingested))
            return BadRequest(new ProblemDetails { Title = "Could not download a valid image from that URL." });
        set(ingested);
        return null;
    }

    private async Task<IActionResult> UploadCoverAsync(
        string kind, Func<string, Task> persist, IFormFile? file, CancellationToken cancellationToken)
    {
        var userId = CurrentUserId();
        if (userId is null) return Unauthorized();
        if (file is null || file.Length == 0) return BadRequest(new ProblemDetails { Title = "Choose an image file." });
        if (file.Length > MaxCoverImageBytes) return BadRequest(new ProblemDetails { Title = "The image must be 5 MB or smaller." });
        var extension = System.IO.Path.GetExtension(file.FileName);
        if (string.IsNullOrWhiteSpace(extension) || !AllowedCoverExtensions.Contains(extension))
            return BadRequest(new ProblemDetails { Title = "Only PNG, JPG, WEBP or GIF images are supported." });
        var contentType = file.ContentType ?? string.Empty;
        if (contentType.Length > 0 && !contentType.StartsWith("image/", StringComparison.OrdinalIgnoreCase))
            return BadRequest(new ProblemDetails { Title = "Only image files are supported." });

        var target = musicStorage.CreateUserCoverUploadPath(userId.Value, kind, extension.ToLowerInvariant());
        await using (var destination = new System.IO.FileStream(
            target, System.IO.FileMode.CreateNew, System.IO.FileAccess.Write, System.IO.FileShare.None, 81920, useAsync: true))
        {
            await file.CopyToAsync(destination, cancellationToken);
        }
        // The ?v= part changes on every upload so browsers never show a stale picture.
        var url = $"/api/profiles/{userId.Value}/{kind}?v={DateTimeOffset.UtcNow.ToUnixTimeSeconds()}";
        await persist(url);
        return Ok(new { url });
    }

    private async Task SetAvatar(CancellationToken cancellationToken, string url)
    {
        var userId = CurrentUserId()!.Value;
        var user = await context.Users.FirstAsync(u => u.Id == userId, cancellationToken);
        user.AvatarUrl = url;
        await context.SaveChangesAsync(cancellationToken);
    }

    private async Task SetBanner(CancellationToken cancellationToken, string url)
    {
        var userId = CurrentUserId()!.Value;
        var user = await context.Users.FirstAsync(u => u.Id == userId, cancellationToken);
        user.CoverUrl = url;
        await context.SaveChangesAsync(cancellationToken);
    }

    private async Task<IActionResult> FollowListAsync(string id, bool followerSide, CancellationToken cancellationToken)
    {
        var target = await FindUserAsync(id, cancellationToken);
        if (target is null) return NotFound();

        var idsQuery = followerSide
            ? context.Follows.Where(f => f.FolloweeId == target.Id).Select(f => f.FollowerId)
            : context.Follows.Where(f => f.FollowerId == target.Id).Select(f => f.FolloweeId);
        var ids = await idsQuery.ToListAsync(cancellationToken);
        var users = await context.Users.AsNoTracking().Where(u => ids.Contains(u.Id)).OrderBy(u => u.Username).ToListAsync(cancellationToken);
        var viewerId = CurrentUserId();
        var items = await MapSummariesAsync(users, viewerId, cancellationToken);
        return Ok(items);
    }

    private async Task<List<UserProfileSummary>> MapSummariesAsync(IReadOnlyList<User> users, int? viewerId, CancellationToken cancellationToken)
    {
        if (users.Count == 0) return new List<UserProfileSummary>();
        var ids = users.Select(u => u.Id).ToArray();

        // One query for follower counts (was N+1 per user).
        var followerCounts = await context.Follows
            .Where(f => ids.Contains(f.FolloweeId))
            .GroupBy(f => f.FolloweeId)
            .Select(g => new { Key = g.Key, Count = g.Count() })
            .ToDictionaryAsync(g => g.Key, g => g.Count, cancellationToken);

        // One query for "who the viewer follows" among these users.
        var followedByViewer = new HashSet<int>();
        if (viewerId.HasValue)
        {
            var following = await context.Follows
                .Where(f => f.FollowerId == viewerId.Value && ids.Contains(f.FolloweeId))
                .Select(f => f.FolloweeId).ToListAsync(cancellationToken);
            followedByViewer = new HashSet<int>(following);
        }

        return users.Select(u => new UserProfileSummary(
            u.Id, u.Username, u.AvatarUrl, u.CoverUrl,
            followerCounts.TryGetValue(u.Id, out var count) ? count : 0,
            followedByViewer.Contains(u.Id))).ToList();
    }

    private async Task<User?> FindUserAsync(string id, CancellationToken cancellationToken)
    {
        if (int.TryParse(id, out var numericId))
            return await context.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == numericId, cancellationToken);
        var name = id.Trim();
        return await context.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Username == name, cancellationToken);
    }

    private int? CurrentUserId() =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId) ? userId : null;

    private static PlaylistResponse MapPlaylist(Playlist playlist, IReadOnlyList<string> orderedSongIds) => new(
        playlist.Slug ?? playlist.Id.ToString(),
        playlist.Name,
        playlist.Color,
        playlist.Tracks,
        playlist.Minutes,
        playlist.Type,
        playlist.Recent,
        playlist.CoverUrl,
        orderedSongIds,
        playlist.IsPublic);
}

public sealed record UserProfileSummary(
    int Id, string Username, string? AvatarUrl, string? CoverUrl, int Followers, bool IsFollowing);

public sealed record UserProfile(
    int Id,
    string Username,
    string? AvatarUrl,
    string? CoverUrl,
    string? Bio,
    DateTime CreatedAt,
    int Followers,
    int Following,
    bool IsFollowing,
    bool IsSelf,
    int PublicPlaylists,
    IReadOnlyList<PlaylistResponse> Playlists,
    bool IsOwner = false,
    ProfileStyleDto? Style = null,
    bool FollowsYou = false,
    bool IsFriend = false,
    IReadOnlyList<string>? Tags = null);

public sealed class UpdateProfileRequest
{
    [StringLength(500)] public string? Bio { get; set; }
    public string? AvatarUrl { get; set; }
    public string? CoverUrl { get; set; }
    public bool? ClearAvatar { get; set; }
    public bool? ClearCover { get; set; }
    public ProfileStyleDto? Style { get; set; }
    public bool? ShareListening { get; set; }
}
