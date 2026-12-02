using System.Net;
using System.Text;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Vawes.Services;

namespace Vawes.Tests;

public sealed class TheAudioDbLookupTests
{
    private sealed class StubHandler(Func<HttpRequestMessage, HttpResponseMessage> responder) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(responder(request));
    }

    private static HttpResponseMessage Json(string body) =>
        new(HttpStatusCode.OK) { Content = new StringContent(body, Encoding.UTF8, "application/json") };

    private static readonly IConfiguration EmptyConfig = new ConfigurationBuilder().Build();

    [Fact]
    public async Task FindTrackImage_ReturnsAlbumThumbForMatchingTrack()
    {
        var handler = new StubHandler(request =>
        {
            var url = request.RequestUri!.ToString();
            if (url.Contains("searchtrack.php"))
                return Json("""{ "track": [ { "idTrack":"1", "idAlbum":"77", "strTrack":"Hey Jude", "strArtist":"The Beatles", "strAlbum":"Past Masters", "strTrackThumb":null } ] }""");
            if (url.Contains("album.php"))
                return Json("""{ "album": [ { "idAlbum":"77", "strAlbum":"Past Masters", "strAlbumThumb":"https://r2.theaudiodb.com/x.jpg" } ] }""");
            return Json("""{ "track": null }""");
        });
        var lookup = new TheAudioDbLookup(new HttpClient(handler), EmptyConfig, NullLogger<TheAudioDbLookup>.Instance);

        var image = await lookup.FindTrackImageAsync("Hey Jude", "The Beatles", null, CancellationToken.None);

        Assert.Equal("https://r2.theaudiodb.com/x.jpg", image);
    }

    [Fact]
    public async Task FindTrackImage_IgnoresUnrelatedResults()
    {
        var handler = new StubHandler(_ => Json("""{ "track": [ { "idAlbum":"1", "strTrack":"Different", "strArtist":"Someone Else", "strTrackThumb":"https://x/y.jpg" } ] }"""));
        var lookup = new TheAudioDbLookup(new HttpClient(handler), EmptyConfig, NullLogger<TheAudioDbLookup>.Instance);

        var image = await lookup.FindTrackImageAsync("Hey Jude", "The Beatles", null, CancellationToken.None);

        Assert.Null(image);
    }

    [Fact]
    public async Task FindAlbumCover_ReturnsAlbumThumb()
    {
        var handler = new StubHandler(request => request.RequestUri!.ToString().Contains("searchalbum.php")
            ? Json("""{ "album": [ { "strAlbum":"Back To Black", "strArtist":"Amy Winehouse", "strAlbumThumb":"https://r2.theaudiodb.com/btb.jpg" } ] }""")
            : Json("""{ "album": null }"""));
        var lookup = new TheAudioDbLookup(new HttpClient(handler), EmptyConfig, NullLogger<TheAudioDbLookup>.Instance);

        var cover = await lookup.FindAlbumCoverAsync("Back To Black", "Amy Winehouse", CancellationToken.None);

        Assert.Equal("https://r2.theaudiodb.com/btb.jpg", cover);
    }

    [Fact]
    public async Task ReturnsNull_WhenProviderUnavailable()
    {
        var handler = new StubHandler(_ => new HttpResponseMessage(HttpStatusCode.ServiceUnavailable));
        var lookup = new TheAudioDbLookup(new HttpClient(handler), EmptyConfig, NullLogger<TheAudioDbLookup>.Instance);

        Assert.Null(await lookup.FindAlbumCoverAsync("a", "b", CancellationToken.None));
        Assert.Null(await lookup.FindTrackImageAsync("t", "a", null, CancellationToken.None));
    }
}
