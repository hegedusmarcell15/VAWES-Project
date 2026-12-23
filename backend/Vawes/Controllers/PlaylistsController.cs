using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Vawes.DTOs;
using Vawes.Models;
using Vawes.Services;

namespace Vawes.Controllers;

[ApiController]
[Route("api/playlists")]
public sealed class PlaylistsController(VaweContext context, Vawes.Services.MusicStorage musicStorage, Vawes.Services.CoverImageStore coverImageStore) : ControllerBase
{
    private const long MaxCoverImageBytes = 5 * 1024 * 1024;
    private static readonly System.Collections.Generic.HashSet<string> AllowedCoverExtensions = new(System.StringComparer.OrdinalIgnoreCase) { ".png", ".jpg", ".jpeg", ".webp", ".gif" };
    [HttpGet]
    public async Task<ActionResult<PageResult<PlaylistResponse>>> List(
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 24,
        CancellationToken cancellationToken = default)
    {
        (page, pageSize) = CatalogPaging.Normalize(page, pageSize);
        var playlists = context.Playlists.AsNoTracking()
            .Include(playlist => playlist.Songs)
            .Where(playlist => playlist.Type != "mine")
            .AsQueryable();
        if (!string.IsNullOrWhiteSpace(search))
            playlists = playlists.Where(playlist => playlist.Name.Contains(search));

        var total = await playlists.CountAsync(cancellationToken);
        var items = await playlists.OrderBy(playlist => playlist.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);
        return Ok(new PageResult<PlaylistResponse>(items.Select(item => MapPlaylist(item)).ToArray(), page, pageSize, total));
    }

    [HttpGet("mine")]
    [Authorize]
    public async Task<IActionResult> Mine(CancellationToken cancellationToken)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        var owned = await context.Playlists.AsNoTracking()
            .Include(playlist => playlist.Songs)
            .Where(playlist => playlist.UserId == userId && playlist.Type == "mine")
            .OrderBy(playlist => playlist.Id)
            .ToListAsync(cancellationToken);
        var sharedIds = await context.PlaylistCollaborators.AsNoTracking()
            .Where(c => c.UserId == userId)
            .Select(c => c.PlaylistId)
            .ToListAsync(cancellationToken);
        var shared = await context.Playlists.AsNoTracking()
            .Include(playlist => playlist.Songs)
            .Where(playlist => sharedIds.Contains(playlist.Id) && playlist.Type == "mine")
            .OrderBy(playlist => playlist.Id)
            .ToListAsync(cancellationToken);
        var playlists = owned.Concat(shared).OrderBy(p => p.Id).ToList();
        var result = new List<PlaylistResponse>(playlists.Count);
        foreach (var playlist in playlists)
        {
            var orderedSongIds = await context.PlaylistSongs.AsNoTracking()
                .Where(link => link.PlaylistId == playlist.Id)
                .OrderBy(link => link.Position)
                .ThenBy(link => link.SongId)
                .Select(link => link.Song.Slug ?? link.SongId.ToString())
                .ToArrayAsync(cancellationToken);
            var isOwner = playlist.UserId == userId;
            result.Add(MapPlaylist(playlist, orderedSongIds)
                with { CanEdit = true, IsOwner = isOwner, UserId = playlist.UserId });
        }
        return Ok(result);
    }

    [HttpPost]
    [Authorize]
    public async Task<ActionResult<PlaylistResponse>> Create(
        [FromBody] CreatePlaylistRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        var playlist = new Playlist
        {
            UserId = userId,
            Name = request.Name.Trim(),
            Slug = $"mine-{Guid.NewGuid():N}",
            Color = "violet",
            Type = "mine",
            Recent = 0,
            Tracks = 0,
            Minutes = 0,
            CoverUrl = string.IsNullOrWhiteSpace(request.CoverUrl) ? null : request.CoverUrl.Trim(),
            IsPublic = request.IsPublic ?? false,
        };
        if (!IsValidHttpUrl(playlist.CoverUrl)) return BadRequest(new ProblemDetails { Title = "Enter a valid HTTP(S) cover image URL." });
        context.Playlists.Add(playlist);
        await context.SaveChangesAsync(cancellationToken);
        return CreatedAtAction(nameof(GetById), new { id = playlist.Slug }, MapPlaylist(playlist));
    }

    [HttpPut("{id}")]
    [Authorize]
    public async Task<ActionResult<PlaylistResponse>> UpdateMine(
        string id,
        [FromBody] UpdatePlaylistRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        var playlist = await FindEditablePlaylist(id, userId, cancellationToken);
        if (playlist is null) return NotFound();
        var isOwner = playlist.UserId == userId;
        var requestedSongIds = request.SongIds.Distinct(StringComparer.Ordinal).ToArray();
        var numericSongIds = requestedSongIds
            .Select(songId => int.TryParse(songId, out var numericId) ? numericId : -1)
            .Where(songId => songId > 0)
            .ToArray();
        var songs = await context.Songs.Where(song =>
                numericSongIds.Contains(song.Id) ||
                (song.Slug != null && requestedSongIds.Contains(song.Slug)))
            .ToListAsync(cancellationToken);
        var songsByPublicId = songs.ToDictionary(
            song => song.Slug ?? song.Id.ToString(),
            StringComparer.Ordinal);
        foreach (var song in songs.Where(song => numericSongIds.Contains(song.Id)))
            songsByPublicId.TryAdd(song.Id.ToString(), song);
        if (requestedSongIds.Any(songId => !songsByPublicId.ContainsKey(songId)))
            return BadRequest(new ProblemDetails { Title = "One or more selected songs do not exist." });

        var oldSongIds = await PlaylistHistory.SongIdsAsync(context, playlist.Id, cancellationToken);
        var oldName = playlist.Name;

        // Only the owner can rename, change visibility, or change the cover.
        if (isOwner)
        {
            playlist.Name = request.Name.Trim();
            if (request.IsPublic is bool isPublic) playlist.IsPublic = isPublic;
            if (request.CoverUrl is not null)
            {
                var coverUrl = request.CoverUrl.Trim();
                if (coverUrl.Length > 500) return BadRequest(new ProblemDetails { Title = "Cover image URL is too long." });
                if (!IsValidHttpUrl(coverUrl)) return BadRequest(new ProblemDetails { Title = "Enter a valid HTTP(S) cover image URL." });
                playlist.CoverUrl = string.IsNullOrWhiteSpace(coverUrl) ? null : coverUrl;
            }
        }
        var orderedSongs = requestedSongIds.Select(songId => songsByPublicId[songId]).ToArray();
        await PlaylistHistory.RecordAsync(context, playlist.Id, userId, oldSongIds, oldName,
            orderedSongs.Select(song => song.Id).ToList(), playlist.Name, restored: false, cancellationToken);
        await SaveSongsAsync(playlist, orderedSongs, cancellationToken);
        return Ok(MapPlaylist(playlist, orderedSongs.Select(song => song.Slug ?? song.Id.ToString()).ToArray())
            with { CanEdit = true, IsOwner = isOwner, UserId = playlist.UserId });
    }

    [HttpPut("{id}/cover")]
    [Authorize]
    public async Task<IActionResult> UpdateCover(string id, [FromBody] UpdatePlaylistCoverRequest request, CancellationToken cancellationToken)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        var playlist = await FindOwnedPlaylist(id, userId, cancellationToken);
        if (playlist is null) return NotFound();

        var coverUrl = request.CoverUrl?.Trim();
        if (coverUrl is { Length: > 500 }) return BadRequest(new ProblemDetails { Title = "Cover image URL is too long." });

        if (string.IsNullOrWhiteSpace(coverUrl))
        {
            playlist.CoverUrl = null; // clear
        }
        else if (Vawes.Services.CoverImageStore.IsSelfHosted(coverUrl) || coverUrl.StartsWith("/api/", StringComparison.OrdinalIgnoreCase))
        {
            playlist.CoverUrl = coverUrl; // already ours; no re-ingest
        }
        else
        {
            if (!Vawes.Services.CoverImageStore.IsValidHttpUrl(coverUrl))
                return BadRequest(new ProblemDetails { Title = "Enter a valid HTTP(S) cover image URL." });
            // Ingest external image server-side and self-host it.
            var ingested = await coverImageStore.IngestPlaylistCoverAsync(playlist.Id, coverUrl, cancellationToken);
            if (string.IsNullOrWhiteSpace(ingested))
                return BadRequest(new ProblemDetails { Title = "Could not download a valid image from that URL." });
            playlist.CoverUrl = ingested;
        }

        await context.SaveChangesAsync(cancellationToken);
        return Ok(MapPlaylist(playlist));
    }

    [HttpPost("{id}/songs")]
    [Authorize]
    public async Task<IActionResult> AddSong(string id, [FromBody] AddPlaylistSongRequest request, CancellationToken cancellationToken)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        var playlist = await FindEditablePlaylist(id, userId, cancellationToken);
        if (playlist is null) return NotFound();

        var songId = request.SongId.Trim();
        int? numericSongId = int.TryParse(songId, out var parsedSongId) ? parsedSongId : null;
        var song = await context.Songs.FirstOrDefaultAsync(item =>
            (numericSongId.HasValue && item.Id == numericSongId.Value) ||
            (item.Slug != null && item.Slug == songId), cancellationToken);
        if (song is null) return BadRequest(new ProblemDetails { Title = "Selected song does not exist." });
        if (playlist.Songs.Any(item => item.Id == song.Id)) return Ok(MapPlaylist(playlist)); // already present, no duplicate

        var oldSongIds = await PlaylistHistory.SongIdsAsync(context, playlist.Id, cancellationToken);
        await PlaylistHistory.RecordAsync(context, playlist.Id, userId, oldSongIds, playlist.Name,
            oldSongIds.Append(song.Id).ToList(), playlist.Name, restored: false, cancellationToken);
        playlist.Songs.Add(song);
        await context.SaveChangesAsync(cancellationToken);
        var link = await context.PlaylistSongs
            .FirstAsync(item => item.PlaylistId == playlist.Id && item.SongId == song.Id, cancellationToken);
        link.Position = await context.PlaylistSongs
            .CountAsync(item => item.PlaylistId == playlist.Id && item.SongId != song.Id, cancellationToken);
        playlist.Tracks = playlist.Songs.Count;
        playlist.Minutes = (int)Math.Round(playlist.Songs.Sum(item => item.DurationSec) / 60d);
        await context.SaveChangesAsync(cancellationToken);

        var orderedSongIds = await context.PlaylistSongs.AsNoTracking()
            .Where(item => item.PlaylistId == playlist.Id)
            .OrderBy(item => item.Position).ThenBy(item => item.SongId)
            .Select(item => item.Song.Slug ?? item.SongId.ToString())
            .ToArrayAsync(cancellationToken);
        return Ok(MapPlaylist(playlist, orderedSongIds));
    }

    [HttpDelete("{id}/songs/{songId}")]
    [Authorize]
    public async Task<IActionResult> RemoveSong(string id, string songId, CancellationToken cancellationToken)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        var playlist = await FindEditablePlaylist(id, userId, cancellationToken);
        if (playlist is null) return NotFound();

        int? numericSongId = int.TryParse(songId, out var parsedSongId) ? parsedSongId : null;
        var song = playlist.Songs.FirstOrDefault(item =>
            (numericSongId.HasValue && item.Id == numericSongId.Value) ||
            (item.Slug != null && item.Slug == songId));
        if (song is not null)
        {
            var oldSongIds = await PlaylistHistory.SongIdsAsync(context, playlist.Id, cancellationToken);
            await PlaylistHistory.RecordAsync(context, playlist.Id, userId, oldSongIds, playlist.Name,
                oldSongIds.Where(oldId => oldId != song.Id).ToList(), playlist.Name, restored: false, cancellationToken);
            playlist.Songs.Remove(song);
            await context.SaveChangesAsync(cancellationToken);
            var links = await context.PlaylistSongs.Where(item => item.PlaylistId == playlist.Id)
                .OrderBy(item => item.Position).ThenBy(item => item.SongId).ToListAsync(cancellationToken);
            for (var i = 0; i < links.Count; i++) links[i].Position = i;
            playlist.Tracks = playlist.Songs.Count;
            playlist.Minutes = (int)Math.Round(playlist.Songs.Sum(item => item.DurationSec) / 60d);
            await context.SaveChangesAsync(cancellationToken);
        }

        var orderedSongIds = await context.PlaylistSongs.AsNoTracking()
            .Where(item => item.PlaylistId == playlist.Id)
            .OrderBy(item => item.Position).ThenBy(item => item.SongId)
            .Select(item => item.Song.Slug ?? item.SongId.ToString())
            .ToArrayAsync(cancellationToken);
        return Ok(MapPlaylist(playlist, orderedSongIds));
    }

    [HttpDelete("{id}")]
    [Authorize]
    public async Task<IActionResult> DeleteMine(string id, CancellationToken cancellationToken)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        var playlist = await FindOwnedPlaylist(id, userId, cancellationToken);
        if (playlist is null) return NotFound();
        context.Playlists.Remove(playlist);
        await context.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    [HttpPost("{id}/cover/upload")]
    [Authorize]
    [Microsoft.AspNetCore.Mvc.RequestFormLimits(MultipartBodyLengthLimit = MaxCoverImageBytes + 1024 * 16)]
    [Microsoft.AspNetCore.Mvc.RequestSizeLimit(MaxCoverImageBytes + 1024 * 16)]
    public async Task<IActionResult> UploadCover(string id, IFormFile? file, CancellationToken cancellationToken)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        var playlist = await FindOwnedPlaylist(id, userId, cancellationToken);
        if (playlist is null) return NotFound();
        if (file is null || file.Length == 0) return BadRequest(new ProblemDetails { Title = "Choose an image file." });
        if (file.Length > MaxCoverImageBytes) return BadRequest(new ProblemDetails { Title = "The image must be 5 MB or smaller." });

        var extension = System.IO.Path.GetExtension(file.FileName);
        if (string.IsNullOrWhiteSpace(extension) || !AllowedCoverExtensions.Contains(extension))
            return BadRequest(new ProblemDetails { Title = "Only PNG, JPG, WEBP or GIF images are supported." });
        var contentType = file.ContentType ?? string.Empty;
        if (contentType.Length > 0 && !contentType.StartsWith("image/", StringComparison.OrdinalIgnoreCase))
            return BadRequest(new ProblemDetails { Title = "Only image files are supported." });

        var targetPath = musicStorage.CreatePlaylistCoverUploadPath(playlist.Id, extension.ToLowerInvariant());
        await using (var destination = new System.IO.FileStream(
            targetPath, System.IO.FileMode.CreateNew, System.IO.FileAccess.Write, System.IO.FileShare.None, 81920, useAsync: true))
        {
            await file.CopyToAsync(destination, cancellationToken);
        }

        playlist.CoverUrl = $"/api/playlists/{playlist.Id}/cover-image";
        await context.SaveChangesAsync(cancellationToken);
        return Ok(new { coverUrl = playlist.CoverUrl });
    }

    [HttpGet("{id:int}/cover-image")]
    public IActionResult CoverImage(int id)
    {
        if (!musicStorage.TryResolvePlaylistCoverPath(id, out var filePath, out var contentType) ||
            !System.IO.File.Exists(filePath))
            return NotFound();
        // Never serve a stale cover; allow cross-origin <img> rendering.
        Response.Headers["Cache-Control"] = "no-cache, must-revalidate";
        Response.Headers["Access-Control-Allow-Origin"] = "*";
        return PhysicalFile(filePath, contentType);
    }

    [HttpGet("{id}")]
    public async Task<ActionResult<PlaylistResponse>> GetById(string id, CancellationToken cancellationToken)
    {
        int? numericId = int.TryParse(id, out var parsedId) ? parsedId : null;
        var playlist = await context.Playlists.AsNoTracking()
            .Include(item => item.Songs)
            .FirstOrDefaultAsync(item => item.Slug == id || (numericId.HasValue && item.Id == numericId.Value), cancellationToken);
        if (playlist is null) return NotFound();
        if (playlist.Type == "mine" && !playlist.IsPublic)
        {
            var uid = TryGetUserId(out var userId) ? userId : (int?)null;
            if (uid != playlist.UserId)
            {
                var isCollaborator = uid.HasValue && await context.PlaylistCollaborators.AsNoTracking()
                    .AnyAsync(c => c.PlaylistId == playlist.Id && c.UserId == uid.Value, cancellationToken);
                if (!isCollaborator) return NotFound();
            }
        }
        if (playlist.Type == "mine")
        {
            var orderedSongIds = await context.PlaylistSongs.AsNoTracking()
                .Where(link => link.PlaylistId == playlist.Id)
                .OrderBy(link => link.Position)
                .ThenBy(link => link.SongId)
                .Select(link => link.Song.Slug ?? link.SongId.ToString())
                .ToArrayAsync(cancellationToken);
            var viewer = TryGetUserId(out var viewerId) ? viewerId : (int?)null;
            var isOwner = viewer == playlist.UserId;
            var canEdit = isOwner || (viewer.HasValue && await context.PlaylistCollaborators.AsNoTracking()
                .AnyAsync(c => c.PlaylistId == playlist.Id && c.UserId == viewer.Value, cancellationToken));
            return Ok(MapPlaylist(playlist, orderedSongIds)
                with { CanEdit = canEdit, IsOwner = isOwner, UserId = playlist.UserId });
        }
        return Ok(MapPlaylist(playlist));
    }

    // ---- History (owner and collaborators) ----

    [HttpGet("{id}/history")]
    [Authorize]
    public async Task<IActionResult> History(string id, CancellationToken cancellationToken)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        var playlist = await FindEditablePlaylist(id, userId, cancellationToken);
        if (playlist is null) return NotFound();
        var isOwner = playlist.UserId == userId;

        var changes = await context.PlaylistChanges.AsNoTracking()
            .Where(change => change.PlaylistId == playlist.Id)
            .OrderByDescending(change => change.Id)
            .Take(100)
            .Select(change => new
            {
                change.Id,
                change.Action,
                change.UserId,
                Username = change.User == null ? null : change.User.Username,
                change.CreatedAt,
                change.AddedSongs,
                change.RemovedSongs,
                change.BeforeName,
                change.AfterName,
            })
            .ToListAsync(cancellationToken);

        var songIds = changes
            .SelectMany(change => PlaylistHistory.Parse(change.AddedSongs).Concat(PlaylistHistory.Parse(change.RemovedSongs)))
            .Distinct()
            .ToList();
        var slugs = await context.Songs.AsNoTracking()
            .Where(song => songIds.Contains(song.Id))
            .Select(song => new { song.Id, song.Slug })
            .ToListAsync(cancellationToken);
        var publicIds = slugs.ToDictionary(song => song.Id, song => song.Slug ?? song.Id.ToString());
        // Songs deleted since then keep their number, so "3 songs removed" still counts three.
        List<string> ToPublicIds(string json) => PlaylistHistory.Parse(json)
            .Select(songId => publicIds.TryGetValue(songId, out var publicId) ? publicId : songId.ToString())
            .ToList();

        return Ok(changes.Select(change =>
        {
            var renamed = change.BeforeName != change.AfterName;
            return new PlaylistChangeResponse(
                change.Id,
                change.Action,
                change.UserId,
                change.Username,
                DateTime.SpecifyKind(change.CreatedAt, DateTimeKind.Utc),
                ToPublicIds(change.AddedSongs),
                ToPublicIds(change.RemovedSongs),
                renamed ? change.BeforeName : null,
                renamed ? change.AfterName : null,
                isOwner || change.Action != PlaylistHistory.Renamed);
        }).ToList());
    }

    /// <summary>Puts the playlist back to how it was before the given change.</summary>
    [HttpPost("{id}/history/{changeId:int}/restore")]
    [Authorize]
    public async Task<ActionResult<PlaylistResponse>> Restore(string id, int changeId, CancellationToken cancellationToken)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        var playlist = await FindEditablePlaylist(id, userId, cancellationToken);
        if (playlist is null) return NotFound();
        var change = await context.PlaylistChanges.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == changeId && item.PlaylistId == playlist.Id, cancellationToken);
        if (change is null) return NotFound();

        // Only the owner can rename, so a collaborator brings back the songs and leaves the name.
        var isOwner = playlist.UserId == userId;
        if (!isOwner && change.Action == PlaylistHistory.Renamed) return Forbid();
        var oldName = playlist.Name;
        var newName = isOwner ? change.BeforeName : oldName;

        var wantedIds = PlaylistHistory.Parse(change.BeforeSongs);
        var songs = await context.Songs.Where(song => wantedIds.Contains(song.Id)).ToListAsync(cancellationToken);
        var songsById = songs.ToDictionary(song => song.Id);
        // Songs deleted from the catalog since then are left out.
        var orderedSongs = wantedIds.Where(songId => songsById.ContainsKey(songId))
            .Select(songId => songsById[songId])
            .ToArray();
        var oldSongIds = await PlaylistHistory.SongIdsAsync(context, playlist.Id, cancellationToken);
        await PlaylistHistory.RecordAsync(context, playlist.Id, userId, oldSongIds, oldName,
            orderedSongs.Select(song => song.Id).ToList(), newName, restored: true, cancellationToken);
        playlist.Name = newName;
        await SaveSongsAsync(playlist, orderedSongs, cancellationToken);
        return Ok(MapPlaylist(playlist, orderedSongs.Select(song => song.Slug ?? song.Id.ToString()).ToArray())
            with { CanEdit = true, IsOwner = isOwner, UserId = playlist.UserId });
    }

    /// <summary>Replaces the playlist's songs, in this order, together with its other unsaved changes.</summary>
    private async Task SaveSongsAsync(Playlist playlist, Song[] orderedSongs, CancellationToken cancellationToken)
    {
        playlist.Songs.Clear();
        foreach (var song in orderedSongs) playlist.Songs.Add(song);
        playlist.Tracks = orderedSongs.Length;
        playlist.Minutes = (int)Math.Round(orderedSongs.Sum(song => song.DurationSec) / 60d);
        await using var transaction = await context.Database.BeginTransactionAsync(cancellationToken);
        await context.SaveChangesAsync(cancellationToken);
        var links = await context.PlaylistSongs
            .Where(link => link.PlaylistId == playlist.Id)
            .ToListAsync(cancellationToken);
        var positionBySongId = orderedSongs
            .Select((song, position) => (song.Id, position))
            .ToDictionary(item => item.Id, item => item.position);
        foreach (var link in links)
            link.Position = positionBySongId[link.SongId];
        await context.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    private async Task<Playlist?> FindOwnedPlaylist(string id, int userId, CancellationToken cancellationToken)
    {
        int? numericId = int.TryParse(id, out var parsedId) ? parsedId : null;
        return await context.Playlists.Include(playlist => playlist.Songs)
            .FirstOrDefaultAsync(playlist =>
                playlist.UserId == userId &&
                playlist.Type == "mine" &&
                (playlist.Slug == id || (numericId.HasValue && playlist.Id == numericId.Value)),
                cancellationToken);
    }

    private async Task<Playlist?> FindEditablePlaylist(string id, int userId, CancellationToken cancellationToken)
    {
        int? numericId = int.TryParse(id, out var parsedId) ? parsedId : null;
        var playlist = await context.Playlists.Include(playlist => playlist.Songs)
            .FirstOrDefaultAsync(playlist =>
                playlist.Type == "mine" &&
                (playlist.Slug == id || (numericId.HasValue && playlist.Id == numericId.Value)),
                cancellationToken);
        if (playlist is null) return null;
        if (playlist.UserId == userId) return playlist;
        var isCollaborator = await context.PlaylistCollaborators.AsNoTracking()
            .AnyAsync(c => c.PlaylistId == playlist.Id && c.UserId == userId, cancellationToken);
        return isCollaborator ? playlist : null;
    }

    // ---- Collaboration (owner-only) ----

    [HttpGet("{id}/collaborators")]
    [Authorize]
    public async Task<IActionResult> ListCollaborators(string id, CancellationToken cancellationToken)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        var playlist = await FindOwnedPlaylist(id, userId, cancellationToken);
        if (playlist is null) return NotFound();

        var collaborators = await context.PlaylistCollaborators.AsNoTracking()
            .Include(c => c.User)
            .Where(c => c.PlaylistId == playlist.Id)
            .OrderBy(c => c.CreatedAt)
            .Select(c => new CollaboratorResponse(
                c.UserId, c.User.Username, c.User.AvatarUrl, c.Role))
            .ToListAsync(cancellationToken);
        return Ok(collaborators);
    }

    [HttpPost("{id}/collaborators")]
    [Authorize]
    public async Task<IActionResult> AddCollaborator(string id, [FromBody] AddCollaboratorRequest request, CancellationToken cancellationToken)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        var playlist = await FindOwnedPlaylist(id, userId, cancellationToken);
        if (playlist is null) return NotFound();

        var username = (request.Username ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(username))
            return BadRequest(new ProblemDetails { Title = "Enter a username." });

        var target = await context.Users.AsNoTracking()
            .FirstOrDefaultAsync(u => u.Username == username, cancellationToken);
        if (target is null) return NotFound(new ProblemDetails { Title = "That user could not be found." });
        if (target.Id == playlist.UserId)
            return BadRequest(new ProblemDetails { Title = "The owner is already part of this playlist." });

        var exists = await context.PlaylistCollaborators
            .AnyAsync(c => c.PlaylistId == playlist.Id && c.UserId == target.Id, cancellationToken);
        if (!exists)
        {
            context.PlaylistCollaborators.Add(new PlaylistCollaborator
            {
                PlaylistId = playlist.Id,
                UserId = target.Id,
                Role = "contributor",
                CreatedAt = DateTime.UtcNow,
            });
            await context.SaveChangesAsync(cancellationToken);
        }

        var collaborators = await context.PlaylistCollaborators.AsNoTracking()
            .Include(c => c.User)
            .Where(c => c.PlaylistId == playlist.Id)
            .OrderBy(c => c.CreatedAt)
            .Select(c => new CollaboratorResponse(c.UserId, c.User.Username, c.User.AvatarUrl, c.Role))
            .ToListAsync(cancellationToken);
        return Ok(collaborators);
    }

    [HttpDelete("{id}/collaborators/{collaboratorUserId}")]
    [Authorize]
    public async Task<IActionResult> RemoveCollaborator(string id, int collaboratorUserId, CancellationToken cancellationToken)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        var playlist = await FindOwnedPlaylist(id, userId, cancellationToken);
        if (playlist is null) return NotFound();

        var link = await context.PlaylistCollaborators
            .FirstOrDefaultAsync(c => c.PlaylistId == playlist.Id && c.UserId == collaboratorUserId, cancellationToken);
        if (link is not null)
        {
            context.PlaylistCollaborators.Remove(link);
            await context.SaveChangesAsync(cancellationToken);
        }
        return NoContent();
    }

    private bool TryGetUserId(out int userId) =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out userId);

    private static bool IsValidHttpUrl(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return true;
        return Uri.TryCreate(value.Trim(), UriKind.Absolute, out var uri) &&
               (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps);
    }

    private static PlaylistResponse MapPlaylist(Playlist playlist, IReadOnlyList<string>? orderedSongIds = null) => new(
        playlist.Slug ?? playlist.Id.ToString(),
        playlist.Name,
        playlist.Color,
        playlist.Tracks,
        playlist.Minutes,
        playlist.Type,
        playlist.Recent,
        playlist.CoverUrl,
        orderedSongIds ?? playlist.Songs.OrderBy(song => song.Id)
            .Select(song => song.Slug ?? song.Id.ToString())
            .ToArray(),
        playlist.IsPublic);
}

public sealed class CreatePlaylistRequest
{
    [Required, StringLength(150, MinimumLength = 1)]
    public string Name { get; set; } = string.Empty;

    public string? CoverUrl { get; set; }

    public bool? IsPublic { get; set; }
}

public sealed class UpdatePlaylistRequest
{
    [Required, StringLength(150, MinimumLength = 1)]
    public string Name { get; set; } = string.Empty;

    [Required]
    public IReadOnlyList<string> SongIds { get; set; } = Array.Empty<string>();

    public string? CoverUrl { get; set; }

    public bool? IsPublic { get; set; }
}

public sealed class AddPlaylistSongRequest
{
    [Required, StringLength(200)]
    public string SongId { get; set; } = string.Empty;
}

/// <summary>Username is null when the account no longer exists; the names are null unless the change renamed the playlist.</summary>
public sealed record PlaylistChangeResponse(
    int Id,
    string Action,
    int? UserId,
    string? Username,
    DateTime CreatedAt,
    IReadOnlyList<string> AddedSongIds,
    IReadOnlyList<string> RemovedSongIds,
    string? OldName,
    string? NewName,
    bool CanRestore);

public sealed record CollaboratorResponse(int UserId, string Username, string? AvatarUrl, string Role);

public sealed class AddCollaboratorRequest
{
    [Required, StringLength(50)]
    public string Username { get; set; } = string.Empty;
}

public sealed class UpdatePlaylistCoverRequest
{
    public string? CoverUrl { get; set; }

    public bool? IsPublic { get; set; }
}




