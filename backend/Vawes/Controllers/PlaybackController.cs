using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Vawes.DTOs;
using Vawes.Models;
using Vawes.Services;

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
    private const double MaxSecondsPerReport = 3600;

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
        var existing = await context.RecentlyPlayed
            .Where(r => r.UserId == userId.Value && r.SongId == song.Id)
            .OrderByDescending(r => r.PlayedAt)
            .FirstOrDefaultAsync(cancellationToken);
        if (existing is not null && (DateTime.UtcNow - existing.PlayedAt).TotalMinutes < 5)
        {
            if (existing.IsHidden)
            {
                // Played again right after clearing the history: it belongs in the new history.
                existing.IsHidden = false;
                await context.SaveChangesAsync(cancellationToken);
            }
            return Ok(new { recorded = false, playId = existing.Id });
        }

        var play = new RecentlyPlayed
        {
            UserId = userId.Value,
            SongId = song.Id,
            PlayedAt = DateTime.UtcNow,
        };
        context.RecentlyPlayed.Add(play);
        // The lasting count behind the "on repeat" tag; clearing the history above never lowers it.
        var listener = await context.Users.FirstOrDefaultAsync(u => u.Id == userId.Value, cancellationToken);
        if (listener is not null) listener.PlayCount++;
        await context.SaveChangesAsync(cancellationToken);
        return Ok(new { recorded = true, playId = play.Id });
    }

    /// <summary>Adds seconds to one of the caller's own plays.</summary>
    [HttpPost("plays/{playId:int}/listened")]
    [Authorize]
    public async Task<IActionResult> AddListened(
        int playId,
        [FromBody] ListenedRequest request,
        CancellationToken cancellationToken)
    {
        var userId = CurrentUserId();
        if (userId is null) return Unauthorized();

        var play = await context.RecentlyPlayed
            .FirstOrDefaultAsync(r => r.Id == playId && r.UserId == userId.Value, cancellationToken);
        if (play is null) return NotFound();

        var seconds = (int)Math.Round(Math.Clamp(request.Seconds, 0, MaxSecondsPerReport));
        play.SecondsListened = Math.Min((play.SecondsListened ?? 0) + seconds, WrappedStats.MaxSecondsPerPlay);
        await context.SaveChangesAsync(cancellationToken);
        return NoContent();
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
        return await RecentPageAsync(userId.Value, page, pageSize, cancellationToken);
    }

    // ---- Clear history (current user) ----

    /// <summary>Empties the visible history. The plays stay stored for the yearly summary.</summary>
    [HttpDelete("recent")]
    [Authorize]
    public async Task<IActionResult> ClearRecent(CancellationToken cancellationToken)
    {
        var userId = CurrentUserId();
        if (userId is null) return Unauthorized();

        var visible = context.RecentlyPlayed.Where(r => r.UserId == userId.Value && !r.IsHidden);
        if (context.Database.IsRelational())
        {
            await visible.ExecuteUpdateAsync(rows => rows.SetProperty(r => r.IsHidden, true), cancellationToken);
        }
        else
        {
            // Tests run on the in-memory provider, which has no bulk statements.
            foreach (var play in await visible.ToListAsync(cancellationToken)) play.IsHidden = true;
            await context.SaveChangesAsync(cancellationToken);
        }
        return NoContent();
    }

    // ---- Recently played (any user, for profiles) ----

    /// <summary>
    /// Same rule as the live "Listening now" card: yourself, or a friend who shares their listening.
    /// </summary>
    [HttpGet("recent/{userId}")]
    [Authorize]
    public async Task<IActionResult> RecentForUser(
        int userId,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken cancellationToken = default)
    {
        var viewerId = CurrentUserId();
        if (viewerId is null) return Unauthorized();
        if (viewerId.Value != userId)
        {
            var shares = await context.Users.AsNoTracking()
                .AnyAsync(u => u.Id == userId && u.ShareListening, cancellationToken);
            if (!shares || !await Friends.AreFriendsAsync(context, viewerId.Value, userId, cancellationToken))
                return Forbid();
        }
        return await RecentPageAsync(userId, page, pageSize, cancellationToken);
    }

    private async Task<IActionResult> RecentPageAsync(int userId, int page, int pageSize, CancellationToken cancellationToken)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = context.RecentlyPlayed.AsNoTracking()
            .Include(r => r.Song)
                .ThenInclude(s => s.Artist)
            .Include(r => r.Song)
                .ThenInclude(s => s.Album)
            .Where(r => r.UserId == userId && !r.IsHidden);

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
                r.PlayedAt,
                r.Song.IsAi))
            .ToListAsync(cancellationToken);

        return Ok(new PageResult<RecentlyPlayedResponse>(items, page, pageSize, total));
    }

    // ---- Yearly summary (current user) ----

    /// <param name="offset">The listener's time zone in minutes east of UTC.</param>
    [HttpGet("wrapped/{year:int}")]
    [Authorize]
    public async Task<IActionResult> Wrapped(
        int year,
        [FromQuery] int offset = 0,
        CancellationToken cancellationToken = default)
    {
        var userId = CurrentUserId();
        if (userId is null) return Unauthorized();
        if (year is < 2000 or > 2100) return BadRequest(new ProblemDetails { Title = "Enter a valid year." });
        offset = Math.Clamp(offset, -WrappedStats.MaxOffset, WrappedStats.MaxOffset);

        // PlayedAt is stored in UTC, so the local year is moved instead of every row.
        var start = WrappedStats.YearStart(year, offset);
        var end = WrappedStats.YearStart(year + 1, offset);
        var rows = await context.RecentlyPlayed.AsNoTracking()
            .Where(r => r.UserId == userId.Value && r.PlayedAt >= start && r.PlayedAt < end)
            .Select(r => new
            {
                r.SongId,
                SongSlug = r.Song.Slug,
                r.Song.DurationSec,
                r.Song.ArtistId,
                ArtistSlug = r.Song.Artist.Slug,
                ArtistName = r.Song.Artist.Name,
                r.PlayedAt,
                r.SecondsListened,
            })
            .ToListAsync(cancellationToken);
        var plays = rows.Select(r => new WrappedPlay(
            r.SongSlug ?? r.SongId.ToString(),
            r.ArtistSlug ?? r.ArtistId.ToString(),
            r.ArtistName,
            r.PlayedAt,
            WrappedStats.SecondsOf(r.SecondsListened, r.DurationSec))).ToList();

        var years = await YearsWithPlaysAsync(userId.Value, offset, cancellationToken);
        return Ok(WrappedStats.Build(year, years, plays, offset));
    }

    /// <summary>Deletes everything the caller ever listened to, for good.</summary>
    [HttpDelete("wrapped")]
    [Authorize]
    public async Task<IActionResult> DeleteListeningData(CancellationToken cancellationToken)
    {
        var userId = CurrentUserId();
        if (userId is null) return Unauthorized();

        var plays = context.RecentlyPlayed.Where(r => r.UserId == userId.Value);
        if (context.Database.IsRelational())
        {
            await plays.ExecuteDeleteAsync(cancellationToken);
        }
        else
        {
            // Tests run on the in-memory provider, which has no bulk statements.
            context.RecentlyPlayed.RemoveRange(await plays.ToListAsync(cancellationToken));
            await context.SaveChangesAsync(cancellationToken);
        }
        return NoContent();
    }

    /// <summary>The local years the user has plays in, newest first.</summary>
    private async Task<List<int>> YearsWithPlaysAsync(int userId, int offset, CancellationToken cancellationToken)
    {
        var own = context.RecentlyPlayed.AsNoTracking().Where(r => r.UserId == userId);
        var first = await own.OrderBy(r => r.PlayedAt).Select(r => (DateTime?)r.PlayedAt).FirstOrDefaultAsync(cancellationToken);
        var last = await own.OrderByDescending(r => r.PlayedAt).Select(r => (DateTime?)r.PlayedAt).FirstOrDefaultAsync(cancellationToken);
        var years = new List<int>();
        if (first is null || last is null) return years;

        var firstYear = first.Value.AddMinutes(offset).Year;
        var lastYear = last.Value.AddMinutes(offset).Year;
        for (var year = lastYear; year >= firstYear; year--)
        {
            var start = WrappedStats.YearStart(year, offset);
            var end = WrappedStats.YearStart(year + 1, offset);
            var played = year == firstYear || year == lastYear ||
                await own.AnyAsync(r => r.PlayedAt >= start && r.PlayedAt < end, cancellationToken);
            if (played) years.Add(year);
        }
        return years;
    }
}

public sealed class ListenedRequest
{
    public double Seconds { get; set; }
}
