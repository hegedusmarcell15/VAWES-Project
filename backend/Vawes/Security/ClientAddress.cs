using Microsoft.AspNetCore.Http;

namespace Vawes.Security;

/// <summary>
/// The visitor's address. Behind the Cloudflare tunnel every request arrives from the tunnel itself,
/// so Cloudflare's CF-Connecting-IP header is the real one; direct requests fall back to the connection.
/// </summary>
public static class ClientAddress
{
    public static string For(HttpContext context)
    {
        var forwarded = context.Request.Headers["CF-Connecting-IP"].ToString().Trim();
        if (forwarded.Length is > 0 and <= 45) return forwarded;
        return context.Connection.RemoteIpAddress?.ToString() ?? "unknown";
    }
}
