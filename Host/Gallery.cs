using System.Reflection;
namespace Lotus;
internal static class Gallery
{
    static readonly Assembly This=typeof(Gallery).Assembly;
    static readonly Dictionary<string,string> Files=This.GetManifestResourceNames()
        .Where(n=>n.StartsWith("Aqua/",StringComparison.Ordinal))
        .ToDictionary(n=>n[5..].Replace('\\','/'),n=>n,StringComparer.Ordinal);
    public static Stream? File(string name)
    {
        if(!Files.TryGetValue(name,out var key))return null;
        return This.GetManifestResourceStream(key);
    }
}
