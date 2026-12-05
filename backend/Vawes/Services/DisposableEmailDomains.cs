namespace Vawes.Services;

/// <summary>
/// Throwaway inbox providers (mailinator and friends) that can't be used to sign up. The list lives in
/// Data/disposable-domains.txt; a subdomain of a listed domain counts too.
/// </summary>
public static class DisposableEmailDomains
{
    private static readonly Lazy<HashSet<string>> Domains = new(Load);

    public static bool IsDisposable(string email)
    {
        var at = email.LastIndexOf('@');
        if (at < 0) return false;
        var domain = email[(at + 1)..].Trim().TrimEnd('.').ToLowerInvariant();

        // "inbox.mailinator.com" is checked as itself, then "mailinator.com".
        while (domain.Contains('.'))
        {
            if (Domains.Value.Contains(domain)) return true;
            domain = domain[(domain.IndexOf('.') + 1)..];
        }
        return false;
    }

    private static HashSet<string> Load()
    {
        var path = Path.Combine(AppContext.BaseDirectory, "Data", "disposable-domains.txt");
        return File.ReadLines(path)
            .Select(line => line.Trim().ToLowerInvariant())
            .Where(line => line.Length > 0 && !line.StartsWith('#'))
            .ToHashSet(StringComparer.Ordinal);
    }
}
