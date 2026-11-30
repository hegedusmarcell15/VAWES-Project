using Vawes.Models;

namespace Vawes.Security;

/// <summary>
/// Resolves administrator access for the API.
/// The persisted <see cref="User.IsAdmin"/> flag is authoritative so that grants and
/// revocations made in the admin console take effect immediately, including for
/// accounts that are not part of the configured bootstrap allowlist.
/// </summary>
public sealed class AdminEmailAllowlist
{
    public const string PolicyName = "AdminOnly";

    public bool IsAllowed(User? user) => user is { IsAdmin: true };
}
