namespace Vawes.Models;

public sealed class Follow
{
    public int FollowerId { get; set; }

    public int FolloweeId { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
