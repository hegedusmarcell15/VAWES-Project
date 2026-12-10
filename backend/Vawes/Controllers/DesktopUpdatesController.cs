using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;

namespace Vawes.Controllers;

/// <summary>
/// Updates for the VAWES desktop app. The app checks latest.json (version, changelog,
/// signature) and downloads the installer it names. The files are signed by the release
/// script, and the app refuses any installer whose signature does not match, so this
/// only has to hand out what is in the folder.
/// </summary>
[ApiController]
[Route("api/desktop")]
public sealed partial class DesktopUpdatesController(IConfiguration configuration, IWebHostEnvironment environment) : ControllerBase
{
    private string Folder
    {
        get
        {
            var configured = configuration["DesktopUpdates:Directory"];
            return Path.GetFullPath(string.IsNullOrWhiteSpace(configured)
                ? Path.Combine(environment.ContentRootPath, "..", "storage", "desktop")
                : configured);
        }
    }

    [HttpGet("latest.json")]
    public IActionResult Manifest()
    {
        var path = Path.Combine(Folder, "latest.json");
        if (!System.IO.File.Exists(path)) return NotFound();
        Response.Headers.CacheControl = "no-cache";
        return PhysicalFile(path, "application/json");
    }

    [HttpGet("files/{name}")]
    public IActionResult Installer(string name)
    {
        if (!InstallerName().IsMatch(name)) return NotFound();
        var path = Path.Combine(Folder, name);
        if (!System.IO.File.Exists(path)) return NotFound();
        return PhysicalFile(path, "application/octet-stream", name, enableRangeProcessing: true);
    }

    // Plain file names only (no folders, no hidden files), installers and their signatures.
    [GeneratedRegex(@"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}\.(exe|sig)$")]
    private static partial Regex InstallerName();
}
