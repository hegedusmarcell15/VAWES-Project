using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace Vawes.Services;

/// <summary>
/// Text normalisation and fuzzy matching shared by the artwork providers.
///
/// Uploads commonly store several featured artists in one field
/// ("Beton.Hofi, ANUBII$") and Hungarian diacritics are often inconsistent
/// between the file tags and the providers, so exact string comparison misses
/// most of the local catalogue. Everything here is accent- and punctuation-
/// insensitive to fix that.
/// </summary>
public static class ArtworkText
{
    private static readonly char[] SeparatorChars = { ',', ';', '&', '/', '(', '|' };

    private static readonly string[] SeparatorWords =
    {
        "feat.", "feat", "ft.", "ft", "with", "x", "×",
    };

    /// <summary>The first billed artist, without featured credits.</summary>
    public static string PrimaryArtist(string? artist)
    {
        var text = (artist ?? string.Empty).Trim();
        if (text.Length == 0) return string.Empty;

        var cut = text.Length;
        foreach (var separator in SeparatorChars)
        {
            var index = text.IndexOf(separator);
            if (index > 0 && index < cut) cut = index;
        }

        var lowered = text.ToLowerInvariant();
        foreach (var word in SeparatorWords)
        {
            // Only cut on a whole word (so "T-Pain" and "Charli XCX" survive).
            var index = IndexOfWholeWord(lowered, word);
            if (index > 0 && index < cut) cut = index;
        }

        return text[..cut].Trim();
    }

    private static int IndexOfWholeWord(string text, string word)
    {
        var start = 0;
        while (start < text.Length)
        {
            var index = text.IndexOf(word, start, StringComparison.Ordinal);
            if (index < 0) return -1;
            var beforeOk = index == 0 || !char.IsLetterOrDigit(text[index - 1]);
            var afterIndex = index + word.Length;
            var afterOk = afterIndex >= text.Length || !char.IsLetterOrDigit(text[afterIndex]);
            if (beforeOk && afterOk) return index;
            start = index + 1;
        }
        return -1;
    }

    /// <summary>Lowercase, accent-free, punctuation-free, single-spaced text.</summary>
    public static string Normalize(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return string.Empty;
        var decomposed = value.Normalize(NormalizationForm.FormD);
        var builder = new StringBuilder(decomposed.Length);
        var previousSpace = false;
        foreach (var character in decomposed)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(character) == UnicodeCategory.NonSpacingMark) continue;
            if (char.IsLetterOrDigit(character))
            {
                builder.Append(char.ToLowerInvariant(character));
                previousSpace = false;
            }
            else if (!previousSpace)
            {
                builder.Append(' ');
                previousSpace = true;
            }
        }
        return builder.ToString().Trim();
    }

    public static bool SameTitle(string? query, string? candidate)
    {
        var left = Normalize(StripTitleNoise(query));
        var right = Normalize(StripTitleNoise(candidate));
        if (left.Length == 0 || right.Length == 0) return false;
        if (left == right) return true;

        // Tolerate prefixes/suffixes like "(Remastered)" or "feat. …".
        if (left.Length >= 4 && right.Length >= 4 && (left.Contains(right) || right.Contains(left)))
        {
            var ratio = Math.Min(left.Length, right.Length) / (double)Math.Max(left.Length, right.Length);
            if (ratio >= 0.55) return true;
        }

        return Similarity(left, right) >= 0.82;
    }

    public static bool SameArtist(string? query, string? candidate)
    {
        var left = Normalize(PrimaryArtist(query));
        var right = Normalize(candidate);
        if (left.Length == 0 || right.Length == 0) return false;
        if (left == right) return true;
        if (left.Contains(right) || right.Contains(left)) return true;

        var leftTokens = left.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        var rightTokens = right.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        var shorter = leftTokens.Length <= rightTokens.Length ? leftTokens : rightTokens;
        var longer = ReferenceEquals(shorter, leftTokens) ? rightTokens : leftTokens;
        return shorter.Length > 0 && shorter.All(token => longer.Contains(token));
    }

    public static bool SameAlbum(string? query, string? candidate)
    {
        var left = Normalize(query);
        var right = Normalize(candidate);
        if (left.Length == 0 || right.Length == 0) return true; // no album to compare
        return left == right || left.Contains(right) || right.Contains(left) || Similarity(left, right) >= 0.8;
    }

    /// <summary>
    /// Drops provider title noise that must not affect matching: bracketed
    /// extras such as "(feat. X)", "(Remastered)" and trailing "feat." credits.
    /// </summary>
    private static string StripTitleNoise(string? value)
    {
        var text = value ?? string.Empty;
        text = Regex.Replace(text, @"[\(\[\{][^\)\]\}]*[\)\]\}]", " ");
        text = Regex.Replace(text, @"\s+", " ").Trim();

        var lowered = text.ToLowerInvariant();
        foreach (var marker in new[] { " feat.", " feat ", " ft.", " ft ", " with " })
        {
            var index = lowered.IndexOf(marker, StringComparison.Ordinal);
            if (index > 0)
            {
                text = text[..index].Trim();
                break;
            }
        }
        return text;
    }

    /// <summary>Word-set Jaccard blended with a normalised edit distance.</summary>
    public static double Similarity(string left, string right)
    {
        if (left == right) return 1;
        if (left.Length == 0 || right.Length == 0) return 0;

        var leftTokens = left.Split(' ', StringSplitOptions.RemoveEmptyEntries).Distinct().ToArray();
        var rightTokens = right.Split(' ', StringSplitOptions.RemoveEmptyEntries).Distinct().ToArray();
        var intersection = leftTokens.Intersect(rightTokens).Count();
        var union = leftTokens.Union(rightTokens).Count();
        var jaccard = union == 0 ? 0 : intersection / (double)union;

        var distance = Levenshtein(left, right);
        var edit = 1 - distance / (double)Math.Max(left.Length, right.Length);
        return Math.Max(jaccard, edit);
    }

    private static int Levenshtein(string left, string right)
    {
        if (left.Length == 0) return right.Length;
        if (right.Length == 0) return left.Length;

        var previous = new int[right.Length + 1];
        var current = new int[right.Length + 1];
        for (var j = 0; j <= right.Length; j++) previous[j] = j;

        for (var i = 1; i <= left.Length; i++)
        {
            current[0] = i;
            for (var j = 1; j <= right.Length; j++)
            {
                var cost = left[i - 1] == right[j - 1] ? 0 : 1;
                current[j] = Math.Min(
                    Math.Min(current[j - 1] + 1, previous[j] + 1),
                    previous[j - 1] + cost);
            }
            (previous, current) = (current, previous);
        }
        return previous[right.Length];
    }
}
