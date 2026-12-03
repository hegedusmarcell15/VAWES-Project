namespace Vawes.Services;

/// <summary>
/// The tags shown next to a name on a profile. Nobody picks a tag for themselves: each one comes from a
/// role, is given out by the owner or an admin, or is earned from real activity. People only choose which
/// of their own tags to show (<see cref="ProfileStyleDto.Tags"/>).
/// </summary>
public static class ProfileTags
{
    public const int EarlyAccounts = 100;
    public const int VeteranDays = 365;
    public const int RisingFollowers = 25;
    public const int CuratorPlaylists = 5;
    public const int RepeatPlays = 1000;
    public const int MaxShown = 3;

    // Keep these in sync with src/profile/tags.js (tests/profileTags.test.js checks it). Rank order.
    public static readonly IReadOnlyList<string> All =
        ["owner", "admin", "vip", "artist", "supporter", "beta", "early", "veteran", "rising", "curator", "repeat"];

    /// <summary>Tags the owner or an admin gives out from the admin dashboard.</summary>
    public static readonly IReadOnlyList<string> Given = ["vip", "artist", "supporter", "beta"];

    /// <summary>What a user's tags are worked out from.</summary>
    /// <param name="EarlierAccounts">How many accounts have a lower id than this one.</param>
    public sealed record Facts(
        bool IsOwner,
        bool IsAdmin,
        IReadOnlyCollection<string> Given,
        int EarlierAccounts,
        DateTime CreatedAt,
        int Followers,
        int PublicPlaylists,
        int Plays);

    /// <summary>Every tag the user has, in rank order.</summary>
    public static IReadOnlyList<string> For(Facts facts, DateTime utcNow)
    {
        var has = new HashSet<string>(facts.Given.Where(Given.Contains));
        if (facts.IsOwner) has.Add("owner");
        if (facts.IsAdmin) has.Add("admin");
        if (facts.EarlierAccounts < EarlyAccounts) has.Add("early");
        if (facts.CreatedAt <= utcNow.AddDays(-VeteranDays)) has.Add("veteran");
        if (facts.Followers >= RisingFollowers) has.Add("rising");
        if (facts.PublicPlaylists >= CuratorPlaylists) has.Add("curator");
        if (facts.Plays >= RepeatPlays) has.Add("repeat");
        return All.Where(has.Contains).ToList();
    }

    /// <summary>Reads <c>users.given_tags</c>: known given ids only, once each, in rank order.</summary>
    public static IReadOnlyList<string> ParseGiven(string? stored)
    {
        if (string.IsNullOrWhiteSpace(stored)) return [];
        var ids = stored.Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries).ToHashSet();
        return Given.Where(ids.Contains).ToList();
    }

    /// <summary>The value stored in <c>users.given_tags</c>; null when there are none.</summary>
    public static string? SerializeGiven(IEnumerable<string> ids)
    {
        var known = ids.ToHashSet();
        var ordered = Given.Where(known.Contains).ToList();
        return ordered.Count == 0 ? null : string.Join(',', ordered);
    }

    /// <summary>
    /// Cleans the tags someone chose to show: known ids, once each, at most three, in their order.
    /// Ownership isn't checked here, because earned tags come and go; it is checked when showing.
    /// Null stays null (the automatic pick).
    /// </summary>
    public static List<string>? SanitizeShown(IEnumerable<string>? ids) =>
        ids?.Where(All.Contains).Distinct().Take(MaxShown).ToList();
}
