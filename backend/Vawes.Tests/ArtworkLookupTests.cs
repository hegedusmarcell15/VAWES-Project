using System.Net;
using System.Text;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging.Abstractions;
using Vawes.Services;

namespace Vawes.Tests;

public sealed class ArtworkLookupTests
{
    private sealed class StubHandler(Func<HttpRequestMessage, HttpResponseMessage> responder) : HttpMessageHandler
    {
        public List<string> Requests { get; } = new();

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Requests.Add(request.RequestUri!.ToString());
            return Task.FromResult(responder(request));
        }
    }

    private static HttpResponseMessage Json(string body, HttpStatusCode status = HttpStatusCode.OK) =>
        new(status) { Content = new StringContent(body, Encoding.UTF8, "application/json") };

    [Fact]
    public async Task CoverArtArchive_ResolvesReleaseGroupToCoverArtArchiveImage()
    {
        const string mbid = "93442af8-d25f-4437-b62f-caae3f95a0f0";
        var handler = new StubHandler(request =>
        {
            var url = request.RequestUri!.ToString();
            if (url.Contains("musicbrainz.org"))
                return Json($$"""{ "release-groups": [ { "id": "{{mbid}}", "title": "Astroworld", "score": 100 } ] }""");
            if (url.Contains("coverartarchive.org"))
                return new HttpResponseMessage(HttpStatusCode.OK);
            return new HttpResponseMessage(HttpStatusCode.NotFound);
        });
        var cache = new MemoryCache(new MemoryCacheOptions());
        var lookup = new CoverArtArchiveLookup(new HttpClient(handler), cache, NullLogger<CoverArtArchiveLookup>.Instance);

        var cover = await lookup.FindAlbumCoverAsync("Astroworld", "Travis Scott", CancellationToken.None);

        Assert.Equal($"https://coverartarchive.org/release-group/{mbid}/front-500", cover);
    }

    [Fact]
    public async Task CoverArtArchive_ReturnsNullWhenNoArtwork()
    {
        var handler = new StubHandler(request =>
            request.RequestUri!.ToString().Contains("musicbrainz.org")
                ? Json("""{ "release-groups": [ { "id": "x", "title": "Astroworld", "score": 100 } ] }""")
                : new HttpResponseMessage(HttpStatusCode.NotFound));
        var lookup = new CoverArtArchiveLookup(new HttpClient(handler), new MemoryCache(new MemoryCacheOptions()), NullLogger<CoverArtArchiveLookup>.Instance);

        var cover = await lookup.FindAlbumCoverAsync("Astroworld", "Travis Scott", CancellationToken.None);

        Assert.Null(cover);
    }

    [Fact]
    public async Task CoverArtArchive_ReturnsNullWhenProviderUnavailable()
    {
        var handler = new StubHandler(_ => new HttpResponseMessage(HttpStatusCode.ServiceUnavailable));
        var lookup = new CoverArtArchiveLookup(new HttpClient(handler), new MemoryCache(new MemoryCacheOptions()), NullLogger<CoverArtArchiveLookup>.Instance);

        var cover = await lookup.FindAlbumCoverAsync("Astroworld", "Travis Scott", CancellationToken.None);

        Assert.Null(cover);
    }

    [Fact]
    public async Task CoverArtArchive_ResolvesTrackToReleaseArtwork()
    {
        const string releaseId = "4cbc6bd7-3ea7-4d7b-8500-cc1a7ecc752a";
        var handler = new StubHandler(request =>
        {
            var url = request.RequestUri!.ToString();
            if (url.Contains("musicbrainz.org"))
                return Json($$"""{ "recordings": [ { "id": "rec", "title": "My Eyes", "score": 100, "releases": [ { "id": "{{releaseId}}", "title": "ASTROWORLD" } ] } ] }""");
            if (url.Contains("coverartarchive.org"))
                return new HttpResponseMessage(HttpStatusCode.OK);
            return new HttpResponseMessage(HttpStatusCode.NotFound);
        });
        var lookup = new CoverArtArchiveLookup(new HttpClient(handler), new MemoryCache(new MemoryCacheOptions()), NullLogger<CoverArtArchiveLookup>.Instance);

        var image = await lookup.FindTrackImageAsync("My Eyes", "Travis Scott", "ASTROWORLD", CancellationToken.None);

        Assert.Equal($"https://coverartarchive.org/release/{releaseId}/front-500", image);
    }

    [Fact]
    public async Task ChainedArtworkLookup_ReturnsFirstOpenSourceResultThenFallback()
    {
        var primary = new FakeLookup(album: null, track: null);
        var fallback = new FakeLookup(album: "https://coverartarchive.org/x/front-500", track: null);
        var chained = new ChainedArtworkLookup(primary, fallback);

        var cover = await chained.FindAlbumCoverAsync("Astroworld", "Travis Scott", CancellationToken.None);

        Assert.Equal("https://coverartarchive.org/x/front-500", cover);
    }

    [Fact]
    public async Task ChainedArtworkLookup_NeverThrowsWhenProviderFails()
    {
        var chained = new ChainedArtworkLookup(new ThrowingLookup(), new FakeLookup(album: "ok", track: "ok"));

        var cover = await chained.FindAlbumCoverAsync("a", "b", CancellationToken.None);
        var track = await chained.FindTrackImageAsync("t", "a", null, CancellationToken.None);

        Assert.Equal("ok", cover);
        Assert.Equal("ok", track);
    }

    private sealed class FakeLookup(string? album, string? track) : IArtworkLookup
    {
        public Task<string?> FindAlbumCoverAsync(string albumTitle, string artist, CancellationToken cancellationToken) => Task.FromResult(album);
        public Task<string?> FindTrackImageAsync(string trackTitle, string artist, string? albumTitle, CancellationToken cancellationToken) => Task.FromResult(track);
    }

    private sealed class ThrowingLookup : IArtworkLookup
    {
        public Task<string?> FindAlbumCoverAsync(string album, string artist, CancellationToken cancellationToken) => throw new InvalidOperationException("boom");
        public Task<string?> FindTrackImageAsync(string track, string artist, string? album, CancellationToken cancellationToken) => throw new InvalidOperationException("boom");
    }
}
