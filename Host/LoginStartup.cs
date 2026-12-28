using Microsoft.Win32;

namespace Lotus;

// A Windows preference shared by the tray and settings. Only a direct user
// action calls Set. Loading a fish archive can never add a login entry.
internal sealed class LoginStartup
{
    const string RunKey=@"Software\Microsoft\Windows\CurrentVersion\Run";
    internal const string Name="一池四时";
    internal const string Switch="--autostart";
    internal readonly record struct State(bool Enabled,bool CanChange,string Hint);
    readonly string keyPath,command;
    public LoginStartup():this(RunKey,Application.ExecutablePath) { }
    internal LoginStartup(string keyPath,string exe)
    {
        this.keyPath=keyPath;
        command=$"\"{Path.GetFullPath(exe)}\" {Switch}";
    }
    static readonly State Unavailable=new(false,false,"无法读取 Windows 启动项，请检查当前账户的权限。");
    static bool AccessError(Exception ex)=>ex is IOException or UnauthorizedAccessException or System.Security.SecurityException;
    static bool IsOurs(string text)
    {
        const string suffix="\" "+Switch;
        if(!text.StartsWith('"')||!text.EndsWith(".exe"+suffix,StringComparison.OrdinalIgnoreCase))return false;
        var path=text[1..^suffix.Length];
        return !path.Contains('"')&&Path.IsPathFullyQualified(path);
    }
    State Inspect(RegistryKey? key)
    {
        var value=key?.GetValue(Name,null,RegistryValueOptions.DoNotExpandEnvironmentNames);
        if(value is null)
            return command.Length>260
                ? new(false,false,"程序路径过长，请移到路径较短的文件夹后再开启。")
                : new(false,true,"登录 Windows 后自动在主屏显示鱼池，仅对当前账户生效。");
        // An older copy may have a different file name. Only replace or
        // remove entries that have our quoted executable and exact argument.
        if(value is not string text||key!.GetValueKind(Name)!=RegistryValueKind.String||!IsOurs(text))
            return new(false,false,"Windows 中已有同名启动项，已保留原设置。");
        if(!string.Equals(command,text,StringComparison.OrdinalIgnoreCase))
            return new(true,true,"启动项指向另一份程序。关闭后重新开启即可改用当前版本。");
        return new(true,true,"下次登录 Windows 时自动在主屏显示鱼池。请保留程序的位置。");
    }
    public State Read()
    {
        try {using var key=Registry.CurrentUser.OpenSubKey(keyPath);return Inspect(key);}
        catch(Exception ex) when(AccessError(ex)){return Unavailable;}
    }
    public (State Status,string Message) Set(bool enabled)
    {
        try{
            using var key=Registry.CurrentUser.CreateSubKey(keyPath);
            var before=Inspect(key);
            if(!before.CanChange)return (before,before.Hint);
            if(enabled&&command.Length>260)return (before,"程序路径过长，未修改启动项。");
            if(enabled)key.SetValue(Name,command,RegistryValueKind.String);
            else key.DeleteValue(Name,false);
            var after=Inspect(key);
            return (after,!after.CanChange||after.Enabled!=enabled ? "启动项未能保存，请重试。" :
                enabled?"已开启开机自启":"已关闭开机自启");
        }catch(Exception ex) when(AccessError(ex)){
            return (Read(),"无法修改 Windows 启动项，请检查当前账户的权限。");
        }
    }
}
