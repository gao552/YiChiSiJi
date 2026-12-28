using System.ComponentModel;
using System.Runtime.InteropServices;
namespace Lotus;

internal static partial class Native
{
    [DllImport("user32.dll",SetLastError=true)] public static extern nint SetParent(nint window,nint parent);
    [DllImport("user32.dll",SetLastError=true)] public static extern int SetWindowLongW(nint window,int index,int value);
    [DllImport("user32.dll",SetLastError=true)] public static extern bool SetWindowPos(nint window,nint behind,int x,int y,int w,int h,uint flags);
    [DllImport("user32.dll",SetLastError=true)] public static extern bool SetLayeredWindowAttributes(nint window,int color,byte alpha,uint flags);
    [DllImport("user32.dll")] public static extern bool ScreenToClient(nint window,ref Point p);
    [DllImport("user32.dll")] public static extern nint GetForegroundWindow();
    [DllImport("user32.dll")] public static extern nint GetWindow(nint window,uint cmd);
    [DllImport("user32.dll")] public static extern bool IsIconic(nint window);
    [DllImport("user32.dll")] public static extern bool PostMessageW(nint window,uint msg,nint w,nint l);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(nint hwnd,out uint pid);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(nint hwnd);
    [DllImport("user32.dll")] public static extern bool GetLastInputInfo(ref LastInput point);
    [StructLayout(LayoutKind.Sequential)] public struct LastInput {public uint Size, Time;}
    public static bool RecentUserInput()
    {
        LastInput l=new(){Size=8};
        return GetLastInputInfo(ref l)&&unchecked((uint)Environment.TickCount-l.Time)<2200;
    }
    public static bool Covered(Screen screen)
    {
        var hwnd=GetForegroundWindow();
        if(hwnd==0 || IsIconic(hwnd) || !IsWindowVisible(hwnd) || !GetWindowRect(hwnd,out var rc))return false;
        if(Class(hwnd) is "WorkerW" or "Progman" or "Shell_TrayWnd" or "Shell_SecondaryTrayWnd") return false;
        var r=screen.WorkingArea;r.Inflate(-12,-12);
        return rc.Bounds.Contains(r);
    }
}

// One opaque layer covers every stationary icon on this screen. The standard shell icon view,
// the desktop contents and the existing wallpaper provider are left intact.
internal class LayerForm : Form
{
    protected override bool ShowWithoutActivation=>true;
    protected override CreateParams CreateParams
    {
        get {var cp=base.CreateParams;cp.ExStyle|=0x80|0x80000|0x08000000;return cp;}
    }
    public LayerForm()
    {
        AutoScaleMode=AutoScaleMode.None;ShowInTaskbar=false;FormBorderStyle=FormBorderStyle.None;
        StartPosition=FormStartPosition.Manual;BackColor=Color.FromArgb(24,66,58);
        Bounds=new Rectangle(-12000,-12000,240,180);
        Text="一池四时 · 水景";
    }
    public void Mount(DesktopTree tree, Rectangle box, nint after)
    {
        if(!tree.Valid)throw new InvalidOperationException("未找到可用的 Windows 桌面");
        Show();
        nint h=Handle;
        Native.SetWindowLongW(h,-16,(Native.GetWindowLongW(h,-16)&~unchecked((int)0x80CF0000))|0x46000000);
        Native.SetParent(h,tree.Parent);
        if(Native.GetParent(h)!=tree.Parent)throw new Win32Exception(Marshal.GetLastWin32Error(),"暂时无法接入桌面");
        Native.SetWindowLongW(h,-20,(Native.GetWindowLongW(h,-20)&~0x40000)|0x80080|0x08000000);
        if(!Native.SetLayeredWindowAttributes(h,0,255,2))throw new Win32Exception(Marshal.GetLastWin32Error(),"无法显示桌面画面");
        Place(tree,box,after);
    }
    public void Place(DesktopTree tree,Rectangle box,nint after)
    {
        var p=box.Location;Native.ScreenToClient(tree.Parent,ref p);
        if(!Native.SetWindowPos(Handle,after,p.X,p.Y,box.Width,box.Height,0x10|0x20|0x40))
            throw new Win32Exception(Marshal.GetLastWin32Error(),"无法定位显示器");
    }
    public void Dismiss()
    {
        if(IsDisposed)return;
        Hide();
        if(IsHandleCreated&&Native.IsWindow(Handle))Native.SetParent(Handle,0);
        Dispose();
    }
}

internal sealed class DesktopLayer : IDisposable
{
    public readonly DesktopTree Tree;
    public readonly Screen Screen;
    public readonly LayerForm Surface=new();
    readonly PondView view;
    readonly Control home;
    readonly TaskbarGlass? taskbar;
    (int bottom,int glass)? shelf;
    bool disposed;
    public bool Healthy=>!disposed && Tree.Valid && !Surface.IsDisposed&&Surface.IsHandleCreated&&
        Native.GetParent(Surface.Handle)==Tree.Parent&&Native.IsWindowVisible(Surface.Handle);
    public DesktopLayer(Screen screen,PondView view,Control home,TaskbarGlass? taskbar)
    {
        this.view=view;this.home=home;this.taskbar=taskbar;Screen=screen;Tree=DesktopTree.Find();
    }
    public void Attach()
    {
        if(!Tree.Valid)throw new InvalidOperationException("未找到资源管理器桌面。请回到 Windows 桌面后重试。");
        Surface.Mount(Tree,Screen.Bounds,0);
        Surface.Controls.Add(view);
        view.Dock=DockStyle.Fill;view.Visible=true;
        Surface.PerformLayout();
        SendLayout();
    }
    public void SendLayout(bool changesOnly=false)
    {
        if(disposed)return;
        var box=Screen.Bounds;
        // The space reserved by Windows and the visible taskbar can differ
        // while autohide is active. Never blur an empty section of the pond.
        int bottom=Math.Max(0,box.Bottom-Screen.WorkingArea.Bottom);
        int glass=taskbar?.BottomHeight(box)??0;
        if(changesOnly&&shelf==(bottom,glass))return;
        shelf=(bottom,glass);
        view.Send(new{kind=changesOnly?"shelf":"layout",desktop=true,width=box.Width,height=box.Height,bottom,glass});
    }
    public void Context()
    {
        var point=Cursor.Position;
        if(!Screen.Bounds.Contains(point))return;
        nint packed=(point.X&65535)|((point.Y&65535)<<16);
        // Ask for the background menu, never the menu of a hidden document.
        Native.PostMessageW(Tree.DefView,0x7B,Tree.DefView,packed);
    }
    public bool InFrontOfIcons()
    {
        if(!Healthy||Surface.Region!=null)return false;
        for(nint h=Native.GetWindow(Surface.Handle,2);h!=0;h=Native.GetWindow(h,2))
            if(h==Tree.DefView)return true;
        return false;
    }
    public void VerifyOrder()
    {
        if(!Healthy)throw new InvalidOperationException("Windows 桌面正在重建，已退回窗口。");
        if(!InFrontOfIcons()) Surface.Place(Tree,Screen.Bounds,0);
    }
    public void Dispose()
    {
        if(disposed)return;
        disposed=true;
        if(!view.IsDisposed&&!home.IsDisposed&&view.Parent==Surface)home.Controls.Add(view);
        Surface.Dismiss();
        if(!view.IsDisposed)view.Send(new{kind="layout",desktop=false,width=0,height=0,bottom=0});
    }
}
