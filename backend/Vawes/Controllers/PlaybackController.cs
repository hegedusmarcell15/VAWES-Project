using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Vawes.DTOs;
using Vawes.Models;

namespace Vawes.Controllers;

/// <summary>
/// Playback history: records when a user starts playing a song and serves
/// the recently-played lists used by Home and profile pages.
/// </summary>
[ApiController]
[Route("api/playback")]
public sealed class PlaybackController(
    VaweContext context) : ControllerBase
{
    private int? CurrentUserId() =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId) ? userId : null;

    // ---- Record a play ----

    [HttpPost("{songId}/play")]
    [Authorize]
    public async Task<IActionResult> RecordPlay(string songId, CancellationToken cancellationToken)
    {
        var userId = CurrentUserId();
        if (userId is null) return Unauthorized();

        int? numericSongId = int.TryParse(songId, out var parsed) ? parsed : null;
        var song = await context.Songs.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Slug == songId || (numericSongId.HasValue && s.Id == numericSongId.Value), cancellationToken);
        if (song is null) return NotFound();

        // Don't log duplicate plays of the same song within a short window.
        var existing = await context.RecentlyPlayed.AsNoTracking()
            .Where(r => r.UserId == userId.Value && r.SongId == song.Id)
            .OrderByDescending(r => r.PlayedAt)
            .FirstOrDefaultAsync(cancellationToken);
        if (existing is not null && (DateTime.UtcNow - existing.PlayedAt).TotalMinutes < 5)
            return Ok(new { recorded = false });

        context.RecentlyPlayed.Add(new RecentlyPlayed
        {
            UserId = userId.Value,
            SongId = song.Id,
            PlayedAt = DateTime.UtcNow,
        });
        // The lasting count behind the "on repeat" tag; clearing the history above never lowers it.
        var listener = await context.Users.FirstOrDefaultAsync(u => u.Id == userId.Value, cancellationToken);
        if (listener is not null) listener.PlayCount++;
        await context.SaveChangesAsync(cancellationToken);
        return Ok(new { recorded = true });
    }

    // ---- Recently played (current user) ----

    [HttpGet("recent")]
    [Authorize]
    public async Task<IActionResult> Recent(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken cancellationToken = default)
    {
        var userId = CurrentUserId();
        if (userId is null) return Unauthorized();

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = context.RecentlyPlayed.AsNoTracking()
            .Include(r => r.Song)
                .ThenInclude(s => s.Artist)
            .Include(r => r.Song)
                .ThenInclude(s => s.Album)
            .Where(r => r.UserId == userId.Value);

        var total = await query.CountAsync(cancellationToken);
        var items = await query.OrderByDescending(r => r.PlayedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(r => new RecentlyPlayedResponse(
                r.Song.Slug ?? r.Song.Id.ToString(),
                r.Song.Title,
                r.Song.Artist.Name,
                r.Song.Artist.Slug ?? r.Song.Artist.Id.ToString(),
                r.Song.Album == null ? string.Empty : r.Song.Album.Title,
                r.Song.Album == null ? null : r.Song.Album.Slug,
                r.Song.DurationSec,
                r.Song.CoverUrl != null ? r.Song.CoverUrl
                    : r.Song.Album != null ? r.Song.Album.CoverUrl : r.Song.Artist.CoverUrl,
                r.PlayedAt))
            .ToListAsync(cancellationToken);

        return Ok(new PageResult<RecentlyPlayedResponse>(items, page, pageSize, total));
    }

    // ---- Clear history (current user) ----

    [HttpDelete("recent")]
    [Authorize]
    public async Task<IActionResult> ClearRecent(CancellationToken cancellationToken)
    {
        var userId = CurrentUserId();
        if (userId is null) return Unauthorized();

        await context.RecentlyPlayed
            .Where(r => r.UserId == userId.Value)
            .ExecuteDeleteAsync(cancellationToken);
        return NoContent();
    }

    // ---- Recently played (any user, for profiles) ----

    [HttpGet("recent/{userId}")]
    public async Task<IActionResult> RecentForUser(
        int userId,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken cancellationToken = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = context.RecentlyPlayed.AsNoTracking()
            .Include(r => r.Song)
                .ThenInclude(s => s.Artist)
            .Include(r => r.Song)
                .ThenInclude(s => s.Album)
            .Where(r => r.UserId == userId);

        var total = await query.CountAsync(cancellationToken);
        var items = await query.OrderByDescending(r => r.PlayedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(r => new RecentlyPlayedResponse(
                r.Song.Slug ?? r.Song.Id.ToString(),
                r.Song.Title,
                r.Song.Artist.Name,
                r.Song.Artist.Slug ?? r.Song.Artist.Id.ToString(),
                r.Song.Album == null ? string.Empty : r.Song.Album.Title,
                r.Song.Album == null ? null : r.Song.Album.Slug,
                r.Song.DurationSec,
                r.Song.CoverUrl != null ? r.Song.CoverUrl
                    : r.Song.Album != null ? r.Song.Album.CoverUrl : r.Song.Artist.CoverUrl,
                r.PlayedAt))
            .ToListAsync(cancellationToken);

        return Ok(new PageResult<RecentlyPlayedResponse>(items, page, pageSize, total));
    }
}
