using System.Globalization;

namespace Vawes.Services;

/// <summary>One play as the yearly summary needs it. <paramref name="PlayedAt"/> is UTC.</summary>
public sealed record WrappedPlay(string SongId, string ArtistId, string ArtistName, DateTime PlayedAt, int Seconds);

public sealed record WrappedSong(string SongId, int Plays, long Seconds);

public sealed record WrappedArtist(string ArtistId, string Name, int Plays, long Seconds);

public sealed record WrappedDay(string Date, long Seconds);

public sealed record WrappedFirstPlay(string SongId, DateTime PlayedAt);

public sealed record WrappedResponse(
    int Year,
    IReadOnlyList<int> Years,
    long TotalSeconds,
    int PlayCount,
    int SongCount,
    int ArtistCount,
    IReadOnlyList<WrappedSong> TopSongs,
    IReadOnlyList<WrappedArtist> TopArtists,
    IReadOnlyList<long> Hours,
    IReadOnlyList<long> Months,
    WrappedDay? TopDay,
    int LongestStreakDays,
    WrappedFirstPlay? FirstPlay);

/// <summary>Adds up a year of plays in the listener's own time.</summary>
public static class WrappedStats
{
    /// <summary>The furthest any time zone is from UTC, in minutes.</summary>
    public const int MaxOffset = 840;

    /// <summary>A song on repeat stays one play, but nobody needs more than this from one of them.</summary>
    public const int MaxSecondsPerPlay = 4 * 60 * 60;

    /// <summary>Plays from before listening time was measured count as the whole song.</summary>
    public static int SecondsOf(int? secondsListened, int durationSec) =>
        Math.Clamp(secondsListened ?? durationSec, 0, MaxSecondsPerPlay);

    /// <summary>The UTC moment when the year starts for someone <paramref name="offset"/> minutes east of UTC.</summary>
    public static DateTime YearStart(int year, int offset) =>
        new DateTime(year, 1, 1, 0, 0, 0, DateTimeKind.Utc).AddMinutes(-offset);

    public static WrappedResponse Build(int year, IReadOnlyList<int> years, IReadOnlyList<WrappedPlay> plays, int offset)
    {
        var hours = new long[24];
        var months = new long[12];
        var days = new SortedDictionary<DateOnly, long>();
        foreach (var play in plays)
        {
            var local = play.PlayedAt.AddMinutes(offset);
            var day = DateOnly.FromDateTime(local);
            hours[local.Hour] += play.Seconds;
            months[local.Month - 1] += play.Seconds;
            days[day] = days.GetValueOrDefault(day) + play.Seconds;
        }

        var songs = plays.GroupBy(play => play.SongId)
            .Select(group => new WrappedSong(group.Key, group.Count(), group.Sum(play => (long)play.Seconds)))
            .OrderByDescending(song => song.Plays).ThenByDescending(song => song.Seconds)
            .ToList();
        var artists = plays.GroupBy(play => play.ArtistId)
            .Select(group => new WrappedArtist(
                group.Key, group.First().ArtistName, group.Count(), group.Sum(play => (long)play.Seconds)))
            .OrderByDescending(artist => artist.Plays).ThenByDescending(artist => artist.Seconds)
            .ToList();

        WrappedDay? topDay = null;
        var longestStreak = 0;
        var streak = 0;
        DateOnly? previous = null;
        foreach (var (day, seconds) in days)
        {
            if (topDay is null || seconds > topDay.Seconds)
                topDay = new WrappedDay(day.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), seconds);
            streak = previous is { } before && before.AddDays(1) == day ? streak + 1 : 1;
            longestStreak = Math.Max(longestStreak, streak);
            previous = day;
        }

        var first = plays.MinBy(play => play.PlayedAt);
        return new WrappedResponse(
            year,
            years,
            plays.Sum(play => (long)play.Seconds),
            plays.Count,
            songs.Count,
            artists.Count,
            songs.Take(10).ToList(),
            artists.Take(5).ToList(),
            hours,
            months,
            topDay,
            longestStreak,
            // The database returns times without a zone; marking them UTC sends the "Z" browsers need.
            first is null ? null : new WrappedFirstPlay(first.SongId, DateTime.SpecifyKind(first.PlayedAt, DateTimeKind.Utc)));
    }
}
