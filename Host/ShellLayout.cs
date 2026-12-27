using System.Runtime.InteropServices;
using System.Text;

namespace Lotus;

// Read-only Explorer interfaces. Never change a PIDL, persist a new position,
// remove an item from a view, or change the user's Desktop folder flags.
internal static class ShellLayout
{
    [ComImport, Guid("85CB6900-4D95-11CF-960C-0080C7F4EE85"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
    interface IShellWindows
    {
        void Count(); void Item(); void Enum(); void Register(); void RegisterPending();
        void Revoke(); void OnNavigate(); void OnActivated();
        [PreserveSig] int FindWindowSW([MarshalAs(UnmanagedType.Struct)] ref object loc,
          [MarshalAs(UnmanagedType.Struct)] ref object root, int type, out int window, int options,
          [MarshalAs(UnmanagedType.IDispatch)] out object dispatcher);
    }
    [ComImport, Guid("6D5140C1-7436-11CE-8034-00AA006009FA"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IServiceProvider
    {
        [PreserveSig] int QueryService(in Guid service, in Guid iid, [MarshalAs(UnmanagedType.Interface)] out IShellBrowser browser);
    }
    [ComImport, Guid("000214E2-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IShellBrowser
    {
        void GetWindow(); void Help(); void InsertMenus(); void SetMenu(); void RemoveMenus(); void SetStatusText();
        void EnableModeless(); void Translate(); void BrowseObject(); void GetStream(); void GetControlWindow();
        void SendControlMsg();
        [PreserveSig] int QueryActiveShellView([MarshalAs(UnmanagedType.IUnknown)] out object view);
    }
    [ComImport, Guid("CDE725B0-CCC9-4519-917E-325D72FAB4CE"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IFolderView
    {
        void ViewMode(); void SetMode(); void GetFolder();
        [PreserveSig] int Item(int index, out nint item);
        [PreserveSig] int ItemCount(uint flags, out int count);
        void Items(); void SelectionMarkedItem(); void FocusedItem();
        [PreserveSig] int GetItemPosition(nint item, out Point p);
        [PreserveSig] int GetSpacing(out Point p);
    }
    [DllImport("shell32.dll")] static extern int SHGetNameFromIDList(nint id, uint mode, out nint text);
    static string? PathFromItem(nint id)
    {
        if (SHGetNameFromIDList(id, 0x80058000, out var text) != 0 || text == 0) return null;
        try { return Marshal.PtrToStringUni(text); }
        finally { Marshal.FreeCoTaskMem(text); }
    }
    static void Check(int hr) { if (hr != 0) throw new COMException("桌面视图暂时不可用", hr); }
    internal sealed record ItemBox(string? File, Rectangle Bounds);
    internal sealed record Icons(List<ItemBox> Items, Point Spacing);
    public static Icons Read(nint iconWindow)
    {
        if (iconWindow == 0 || !Native.GetWindowRect(iconWindow, out var vr))
            throw new InvalidOperationException("未找到桌面图标窗口");
        object? dispatcher = null, view = null;
        IShellBrowser? browser = null;
        object windows = Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("9BA05972-F6A8-11CF-A442-00A0C90A8F39"),true)!)!;
        try
        {
            object at=0, root=Type.Missing;
            Check(((IShellWindows)windows).FindWindowSW(ref at, ref root, 8, out _, 1, out dispatcher));
            Check(((IServiceProvider)dispatcher).QueryService(new Guid("4C96BE40-915C-11CF-99D3-00AA004AE837"),typeof(IShellBrowser).GUID,out browser));
            Check(browser.QueryActiveShellView(out view));
            var folder = (IFolderView)view;
            Check(folder.ItemCount(2, out var count)); // SVGIO_ALLVIEW
            Check(folder.GetSpacing(out var spacing));
            if (spacing.X < 10 || spacing.Y < 10 || count < 0 || count > 20000) throw new InvalidOperationException("图标间距无效");
            var icons = new List<ItemBox>(count);
            for (int i=0;i<count;i++)
            {
                Check(folder.Item(i, out var pidl));
                if (pidl == 0) throw new InvalidOperationException("图标列表正在刷新");
                try
                {
                    Check(folder.GetItemPosition(pidl, out var p));
                    icons.Add(new ItemBox(PathFromItem(pidl), new Rectangle(vr.Left+p.X,vr.Top+p.Y,spacing.X,spacing.Y)));
                }
                finally { Marshal.FreeCoTaskMem(pidl); }
            }
            return new Icons(icons,spacing);
        }
        finally
        {
            foreach (var o in new object?[]{view,browser,dispatcher,windows})
                if (o != null && Marshal.IsComObject(o)) Marshal.ReleaseComObject(o);
        }
    }
}

internal record DesktopTree(nint Parent, nint DefView, nint List, nint Worker)
{
    public bool Valid => Parent != 0 && List != 0 && DefView != 0 && Native.IsWindow(Parent)
        && Native.IsWindow(DefView) && Native.IsWindow(List);
    public static DesktopTree Find()
    {
        nint parent = Native.FindWindow("Progman",null);
        nint def = Native.FindWindowEx(parent,0,"SHELLDLL_DefView",null);
        if (def == 0)
        {
            Native.EnumWindows((hwnd,_)=>{
                nint d = Native.FindWindowEx(hwnd,0,"SHELLDLL_DefView",null);
                if (d==0) return true;
                parent=hwnd; def=d; return false;
            },0);
        }
        var list = def==0 ? 0 : Native.FindWindowEx(def,0,"SysListView32",null);
        var worker = Native.FindWindowEx(parent,0,"WorkerW",null);
        if (worker==0 && Native.Class(parent)=="WorkerW") worker = Native.FindWindowEx(0,parent,"WorkerW",null);
        return new DesktopTree(parent,def,list,worker);
    }
}

internal static partial class Native
{
    public delegate bool WindowCallback(nint window,nint param);
    [DllImport("user32.dll")] public static extern bool EnumWindows(WindowCallback cb,nint param);
    [DllImport("user32.dll")] public static extern bool IsWindow(nint window);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(nint window);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern nint FindWindow(string cls,string? title);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern nint FindWindowEx(nint root,nint after,string? cls,string? title);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(nint window,StringBuilder text,int max);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(nint window,out Rect r);
    [DllImport("user32.dll")] public static extern nint GetParent(nint window);
    [DllImport("user32.dll")] public static extern int GetWindowLongW(nint window,int index);
    [DllImport("user32.dll")] public static extern uint GetDpiForWindow(nint window);
    [StructLayout(LayoutKind.Sequential)]
    public struct Rect
    {
        public int Left,Top,Right,Bottom;
        public readonly Rectangle Bounds => Rectangle.FromLTRB(Left,Top,Right,Bottom);
    }
    public static string Class(nint wnd)
    {
        var sb=new StringBuilder(180);
        GetClassName(wnd,sb,sb.Capacity);
        return sb.ToString();
    }
    public static string Describe(nint wnd)
    {
        if (wnd==0) return "—";
        GetWindowRect(wnd,out var r);
        return $"{Class(wnd)} {wnd:X} {r.Bounds} dpi={GetDpiForWindow(wnd)} style={GetWindowLongW(wnd,-16):X} ex={GetWindowLongW(wnd,-20):X} visible={IsWindowVisible(wnd)}";
    }
}
