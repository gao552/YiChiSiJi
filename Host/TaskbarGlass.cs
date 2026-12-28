using System.Runtime.InteropServices;

namespace Lotus;

// Track each Explorer taskbar independently of where the pond is displayed.
// The backdrop is drawn by the pond. Explorer still owns every button and hit test.
internal sealed class TaskbarGlass(Action<object> publish) : IDisposable
{
    const int ExStyle=-20,Layered=0x80000;
    const uint UseAlpha=2;
    const byte Opacity=196;
    [DllImport("user32.dll")] static extern nint GetShellWindow();
    [DllImport("user32.dll")] static extern bool GetLayeredWindowAttributes(nint window,out int key,out byte alpha,out uint flags);

    readonly record struct Bar(nint Window,uint Process);
    readonly record struct Original(bool Layered,int Key);
    readonly Dictionary<Bar,Original> owned=[];
    readonly HashSet<Bar> external=[];
    bool enabled,disposed;
    string? lastHint;

    static bool Taskbar(nint window,uint shell)
    {
        if(shell==0||window==0||!Native.IsWindow(window))return false;
        Native.GetWindowThreadProcessId(window,out var pid);
        return pid==shell && Native.Class(window) is "Shell_TrayWnd" or "Shell_SecondaryTrayWnd";
    }
    static IEnumerable<Bar> FindBars()
    {
        Native.GetWindowThreadProcessId(GetShellWindow(),out var shell);
        foreach(string name in new[]{"Shell_TrayWnd","Shell_SecondaryTrayWnd"}){
            nint h=0;
            while((h=Native.FindWindowEx(0,h,name,null))!=0)
                if(Taskbar(h,shell))yield return new(h,shell);
        }
    }
    static bool AtOpacity(nint window,byte alpha,out int key)=>
        GetLayeredWindowAttributes(window,out key,out var current,out var flags)&&flags==UseAlpha&&current==alpha;
    static bool SetStyle(nint window,int style)=>
        Native.SetWindowLongW(window,ExStyle,style)!=0||Marshal.GetLastPInvokeError()==0;

    void Attach(Bar bar)
    {
        var h=bar.Window;
        int style=Native.GetWindowLongW(h,ExStyle);
        bool layered=(style&Layered)!=0;
        if(owned.ContainsKey(bar)&&layered&&AtOpacity(h,Opacity,out _))return;
        // Do not take over colour-keyed, per-pixel or already translucent bars.
        int key=0;
        if(layered&&!AtOpacity(h,255,out key)){owned.Remove(bar);external.Add(bar);return;}
        external.Remove(bar);
        if(!layered&&!SetStyle(h,style|Layered))return;
        if(Native.SetLayeredWindowAttributes(h,0,Opacity,UseAlpha)){
            owned.TryAdd(bar,new(layered,key));
        }else if(!layered&&Taskbar(h,bar.Process)){
            SetStyle(h,Native.GetWindowLongW(h,ExStyle)&~Layered);
        }
    }
    void Restore()
    {
        foreach(var (bar,before) in owned.ToArray()){
            var h=bar.Window;
            if(Taskbar(h,bar.Process)&&AtOpacity(h,Opacity,out var key)&&key==0){
                // Preserve all unrelated style changes since attachment.
                if(before.Layered){
                    if(!Native.SetLayeredWindowAttributes(h,before.Key,255,UseAlpha))continue;
                }else if(!SetStyle(h,Native.GetWindowLongW(h,ExStyle)&~Layered))continue;
            }
            owned.Remove(bar);
        }
        external.Clear();
    }
    public int BottomHeight(Rectangle screen)
    {
        if(!enabled||disposed)return 0;
        foreach(var bar in owned.Keys){
            if(!Native.IsWindowVisible(bar.Window)||!Native.GetWindowRect(bar.Window,out var rect))continue;
            var band=Rectangle.Intersect(screen,rect.Bounds);
            if(band.Bottom==screen.Bottom&&band.Width>=screen.Width*.9&&band.Height>4)
                return band.Height;
        }
        return 0;
    }
    public void Set(bool value)
    {
        enabled=value;Publish();
    }
    public void Publish(){lastHint=null;Refresh();}
    public void Refresh()
    {
        if(disposed)return;
        string hint;
        if(!enabled){
            if(owned.Count!=0||external.Count!=0)Restore();
            hint=owned.Count==0?"开启后，任务栏会透出池底的光影。":"正在还原任务栏…";
        }else{
            var bars=FindBars().ToHashSet();
            foreach(var bar in owned.Keys.ToArray())if(!Taskbar(bar.Window,bar.Process))owned.Remove(bar);
            external.IntersectWith(bars);
            foreach(var bar in bars)Attach(bar);
            hint=bars.Count==0?"等待 Windows 任务栏就绪…":
                external.Count!=0?"已保留其他程序设置的任务栏透明度。":
                bars.Any(b=>!owned.ContainsKey(b))?"部分任务栏暂时无法调整，将自动重试。":
                "切屏时保持磨砂，关闭开关或退出程序后还原。";
        }
        if(hint==lastHint)return;
        lastHint=hint;
        publish(new{kind="taskbarGlass",enabled,hint});
    }
    public void Dispose()
    {
        disposed=true;
        Restore();
    }
}
