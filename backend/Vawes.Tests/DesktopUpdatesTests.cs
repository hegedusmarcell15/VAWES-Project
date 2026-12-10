using System.Net;
using System.Net.Http.Headers;

namespace Vawes.Tests;

public sealed class DesktopUpdatesTests : IDisposable
{
    private readonly string directory = Path.Combine(Path.GetTempPath(), "vawes-desktop-tests", Guid.NewGuid().ToString("N"));
    private readonly VawesApplicationFactory factory;

    public DesktopUpdatesTests()
    {
        Directory.CreateDirectory(directory);
        factory = new VawesApplicationFactory(settings: new Dictionary<string, string?>
        {
            ["DesktopUpdates:Directory"] = directory,
        });
    }

    public void Dispose()
    {
        factory.Dispose();
        Directory.Delete(directory, recursive: true);
    }

    [Fact]
    public async Task Manifest_IsServedFresh()
    {
        await File.WriteAllTextAsync(Path.Combine(directory, "latest.json"), """{"version":"1.7.0"}""");
        using var client = factory.CreateClient();

        var response = await client.GetAsync("/api/desktop/latest.json");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("application/json", response.Content.Headers.ContentType?.MediaType);
        Assert.True(response.Headers.CacheControl?.NoCache);
        Assert.Equal("""{"version":"1.7.0"}""", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Manifest_IsMissingUntilTheFirstRelease()
    {
        using var client = factory.CreateClient();

        var response = await client.GetAsync("/api/desktop/latest.json");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Installer_DownloadsInRanges()
    {
        await File.WriteAllBytesAsync(Path.Combine(directory, "VAWES_1.7.0_x64-setup.exe"), [1, 2, 3, 4, 5]);
        using var client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/desktop/files/VAWES_1.7.0_x64-setup.exe");
        request.Headers.Range = new RangeHeaderValue(1, 2);

        var response = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.PartialContent, response.StatusCode);
        Assert.Equal([2, 3], await response.Content.ReadAsByteArrayAsync());
    }

    [Theory]
    [InlineData("..%2Fsecret.exe")]
    [InlineData("secret.dll")]
    [InlineData("latest.json")]
    [InlineData(".hidden.exe")]
    public async Task Files_OnlyServesInstallersFromTheFolder(string name)
    {
        await File.WriteAllTextAsync(Path.Combine(directory, "secret.dll"), "x");
        await File.WriteAllTextAsync(Path.Combine(directory, ".hidden.exe"), "x");
        await File.WriteAllTextAsync(Path.Combine(Path.GetDirectoryName(directory)!, "secret.exe"), "x");
        using var client = factory.CreateClient();

        var response = await client.GetAsync($"/api/desktop/files/{name}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}
