using Microsoft.EntityFrameworkCore;
using Vawes.Models;

namespace Vawes.Services;

/// <summary>Friends are two users who follow each other.</summary>
public static class Friends
{
    public static async Task<bool> AreFriendsAsync(VaweContext context, int a, int b, CancellationToken cancellationToken = default)
    {
        if (a == b) return false;
        var links = await context.Follows.AsNoTracking()
            .CountAsync(f => (f.FollowerId == a && f.FolloweeId == b) || (f.FollowerId == b && f.FolloweeId == a), cancellationToken);
        return links == 2;
    }

    public static Task<List<int>> FriendIdsAsync(VaweContext context, int userId, CancellationToken cancellationToken = default) =>
        context.Follows.AsNoTracking()
            .Where(f => f.FollowerId == userId)
            .Select(f => f.FolloweeId)
            .Where(id => context.Follows.Any(back => back.FollowerId == id && back.FolloweeId == userId))
            .ToListAsync(cancellationToken);
}
