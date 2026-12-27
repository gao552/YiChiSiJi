using System.Diagnostics;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace Lotus;

internal sealed record WaterApp(string Key, string Title, string Path, string Target, string Arguments,
    long Stamp, long Size, string IconFile, string Icon)
{
    public object ToView() => new { id = Key, title = Title, icon = Icon };
}

// The renderer only sees an opaque id, a display name and a PNG. No file paths or
// shell commands are accepted back from the page.
internal sealed partial class DesktopApps
{
    public static string[] Roots => new[] {
        Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),
        Environment.GetFolderPath(Environment.SpecialFolder.CommonDesktopDirectory)
    }.Where(x => !string.IsNullOrWhiteSpace(x) && Directory.Exists(x))
     .Distinct(StringComparer.OrdinalIgnoreCase).ToArray();

    private readonly Dictionary<string, WaterApp> previous = new(StringComparer.OrdinalIgnoreCase);
    private static readonly HashSet<string> Hosts = new(StringComparer.OrdinalIgnoreCase) {
        "cmd", "conhost", "powershell", "powershell_ise", "pwsh", "wt", "windowsterminal",
        "wscript", "cscript", "mshta", "regedit", "reg", "msiexec", "rundll32", "regsvr32",
        "explorer", "control", "mmc", "java", "javaw", "pythonw", "python", "py", "msiexec",
        "bash", "wsl", "wslhost", "node", "deno", "php", "perl", "ruby", "sh", "wslg", "ssh"
    };
    [GeneratedRegex(@"^steam://rungameid/[0-9]{1,20}/?$",RegexOptions.IgnoreCase|RegexOptions.CultureInvariant)]
    private static partial Regex Steam();
    [GeneratedRegex(@"(?:^|\s|[""'=])(?:[a-z]:[/\\]|\\\\|\.{1,2}[/\\]|[/\\]{1}[\w\u0080-\uFFFF]+[/\\]|file:|https?:|ms-office:|shell:)|\.[a-z\d]{1,8}(?:[""'\s]|$|[?#])",RegexOptions.IgnoreCase|RegexOptions.CultureInvariant)]
    private static partial Regex FileArgument();

    // Non-option arguments are rejected by default. In particular a shortcut to
    // Word with a file argument, or to a browser with a URL, is not an app.
    internal static bool IsProgram(string target, string arguments)
    {
        if (string.IsNullOrWhiteSpace(target) || !Path.IsPathFullyQualified(target)
            || target.StartsWith(@"\\", StringComparison.Ordinal)
            || !".exe".Equals(Path.GetExtension(target), StringComparison.OrdinalIgnoreCase)
            || Hosts.Contains(Path.GetFileNameWithoutExtension(target))) return false;
        var args = arguments.Trim();
        if (args.Length == 0) return true;
        var bare = args.Replace("\"", "");
        if (FileArgument().IsMatch(bare) || bare.IndexOfAny(['\r','\n','&','|','>','<','%',';','\0']) >= 0) return false;
        if (bare.Equals("from-desktop", StringComparison.OrdinalIgnoreCase)) return true;
        // Includes installed PWA shortcuts (--profile-directory=... --app-id=...).
        return Regex.IsMatch(bare, @"^[-/][-\w]+(?:[=:][\w\- ]+)?(?:\s+[-/][-\w]+(?:[=:][\w\- ]+)?)*$",RegexOptions.CultureInvariant, TimeSpan.FromMilliseconds(40));
    }

    static string? SteamUrl(string file)
    {
        if (new FileInfo(file).Length > 32768) return null;
        var lines = File.ReadLines(file).Select(x => x.Trim()).Where(x => x.StartsWith("URL=", StringComparison.OrdinalIgnoreCase)).ToArray();
        if (lines.Length != 1) return null;
        var url = lines[0][4..].Trim();
        return Steam().IsMatch(url) ? url : null;
    }
    static object Wsh() => Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell", true)!)!;
    static WaterApp? Resolve(string file, object shell)
    {
        var f = new FileInfo(file);
        if (!f.Exists || (f.Attributes & (FileAttributes.Directory | FileAttributes.Hidden |
            FileAttributes.System | FileAttributes.ReparsePoint | FileAttributes.Offline)) != 0) return null;
        string target, args = "", image="";
        switch (f.Extension.ToLowerInvariant())
        {
            case ".lnk":
                if (f.Length > 1024 * 1024) return null;
                object sc = ((dynamic)shell).CreateShortcut(f.FullName);
                try {
                    target = Environment.ExpandEnvironmentVariables((string)((dynamic)sc).TargetPath ?? "");
                    args = ((string)((dynamic)sc).Arguments ?? "").Trim();
                    image = ((string)((dynamic)sc).IconLocation ?? "").Trim();
                } finally { Marshal.FinalReleaseComObject(sc); }
                if (!IsProgram(target, args) || !File.Exists(target)) return null;
                break;
            case ".exe":
                target = f.FullName;
                if (!IsProgram(target, "")) return null;
                break;
            case ".url":
                target = SteamUrl(file) ?? "";
                if (target.Length == 0) return null;
                image = File.ReadLines(file).Select(x=>x.Trim()).FirstOrDefault(x=>x.StartsWith("IconFile=",StringComparison.OrdinalIgnoreCase))?[9..].Trim() ?? "";
                break;
            default: return null;
        }
        string key = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(f.FullName.ToUpperInvariant())))[..24];
        return new WaterApp(key, Path.GetFileNameWithoutExtension(f.Name), f.FullName,
            target, args, f.LastWriteTimeUtc.Ticks, f.Length, image, "");
    }
    internal WaterApp[] Scan(string[]? folders = null, bool icons = true)
    {
        object shell = Wsh();
        var next = new Dictionary<string, WaterApp>(StringComparer.OrdinalIgnoreCase);
        try
        {
            foreach (var root in folders ?? Roots)
            {
                string[] files;
                try { files = Directory.GetFiles(root); } catch { continue; }
                foreach (string file in files)
                {
                    try
                    {
                        var resolved = Resolve(file, shell);
                        if (resolved == null) continue;
                        if (previous.TryGetValue(file, out var old) && resolved == (old with { Icon="" }) && (!icons || old.Icon.Length > 0))
                            next[file] = old;
                        else next[file] = resolved with { Icon = icons ? ShellIcon.Get(resolved) : "" };
                    }
                    catch (Exception) { /* Unknown and unreadable entries stay on the real desktop. */ }
                }
            }
        }
        finally { Marshal.FinalReleaseComObject(shell); }
        previous.Clear();
        foreach (var kv in next) previous.Add(kv.Key, kv.Value);
        return next.Values.OrderBy(v => v.Title, StringComparer.CurrentCultureIgnoreCase).ToArray();
    }

    internal static bool StillValid(WaterApp app) => CheckIdentity(app,Roots);
    internal static bool CheckIdentity(WaterApp app,IEnumerable<string> roots)
    {
        if (!roots.Contains(Path.GetDirectoryName(app.Path),StringComparer.OrdinalIgnoreCase)) return false;
        var shell = Wsh();
        try { return Resolve(app.Path, shell) == (app with { Icon = "" }); }
        catch { return false; }
        finally { Marshal.FinalReleaseComObject(shell); }
    }
    internal static ProcessStartInfo StartInfo(WaterApp app) =>
        new(app.Path.EndsWith(".url", StringComparison.OrdinalIgnoreCase) ? app.Target : app.Path) { UseShellExecute = true };
    public static bool Launch(WaterApp app)
    {
        try {
            if (!StillValid(app)) return false;
            Process.Start(StartInfo(app));
            return true;
        } catch { return false; }
    }
}

internal static class ShellIcon
{
    // Prefer the chosen icon resource. Extracting the .lnk itself would paint
    // Explorer's arrow overlay or an unhelpful blank-document placeholder.
    public static string Get(WaterApp app)
    {
        foreach (var source in new[]{app.IconFile, app.Target}.Distinct(StringComparer.OrdinalIgnoreCase)) {
            try {
                string path=Environment.ExpandEnvironmentVariables(source);
                int index = 0, split=path.LastIndexOf(',');
                if (split>=0 && int.TryParse(path[(split+1)..],out index)) path=path[..split];
                path=path.Trim(' ','"');
                if(!Path.IsPathFullyQualified(path)||path.StartsWith(@"\\",StringComparison.Ordinal)) continue;
                string extension=Path.GetExtension(path).ToLowerInvariant();
                if(extension is not (".ico" or ".exe" or ".dll") || !File.Exists(path))continue;
                if(extension==".ico"&&new FileInfo(path).Length>5_000_000)continue;
                using var ico=extension==".ico"?new Icon(path,64,64):Icon.ExtractIcon(path,index,64);
                if(ico==null)continue;
                using var b = ico.ToBitmap();
                using var png = new MemoryStream();
                b.Save(png, ImageFormat.Png);
                return "data:image/png;base64," + Convert.ToBase64String(png.ToArray());
            } catch { /* The short display name makes a useful fallback. */ }
        }
        return "";
    }
}
