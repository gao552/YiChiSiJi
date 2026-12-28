using System.Text;
using System.Diagnostics;

namespace Lotus;
internal static class Program
{
    [STAThread]
    public static int Main(string[] args)
    {
        ApplicationConfiguration.Initialize();
        if(args.FirstOrDefault()==UpdateInstaller.Switch){
            if(!UpdateInstaller.Resume(args,out var restart))return 1;
            args=restart;
        }
        if (args.Length==2 && args[0]=="--check") return Check(args[1]);
        if (args.Length>=5 && args[0]=="--render") return RenderTest.Run(args);
        if(args.Length>1&&args[0]=="--probe"){
            using var probe=new LotusWindow(args);
            Application.Run(probe);return probe.Outcome;
        }
        if(args.Length==1&&args[0]=="--exit"){
            if(EventWaitHandle.TryOpenExisting(@"Local\YichiSishi.Exit.1",out var quit)){
                using(quit)quit.Set();
            }
            return 0;
        }
        using var gate=new Mutex(true,@"Local\YichiSishi.Aquarium.1",out var first);
        using var recall=new EventWaitHandle(false,EventResetMode.AutoReset,@"Local\YichiSishi.Preview.1");
        // A delayed Windows logon launch must not disturb an already open pond.
        if(!first){if(!args.Contains(LoginStartup.Switch))recall.Set();return 0;}
        try{
            using var stop=new EventWaitHandle(false,EventResetMode.AutoReset,@"Local\YichiSishi.Exit.1");
            using var window=new LotusWindow(args,recall,stop);
            Application.Run(window);
            return window.Outcome;
        }finally{gate.ReleaseMutex();}
    }
    internal static int Check(string file)
    {
        var text=new StringBuilder();
        void Say(string t)=>text.AppendLine(t);
        try
        {
            foreach (var s in Screen.AllScreens) Say($"{s.DeviceName} {s.Bounds} primary={s.Primary}");
            var watch=Stopwatch.StartNew();
            var apps=new DesktopApps().Scan();
            Say($"In {watch.ElapsedMilliseconds}ms: apps={apps.Length}, icons={apps.Count(a=>a.Icon.Length>0)} launchable={apps.Count(DesktopApps.StillValid)}");
            Say("Types: "+string.Join(" ",apps.GroupBy(a=>Path.GetExtension(a.Path).ToLowerInvariant()).Select(g=>$"{g.Key}={g.Count()}")));
            var tree=DesktopTree.Find();
            Say("Desktop parent: "+Native.Describe(tree.Parent));
            Say("Icons: "+Native.Describe(tree.List));
            Say("Worker: "+Native.Describe(tree.Worker));
            for (nint child=Native.FindWindowEx(tree.Parent,0,null,null);child!=0;child=Native.FindWindowEx(tree.Parent,child,null,null))
                Say("  "+Native.Describe(child));
            if (!tree.Valid) throw new InvalidOperationException("Could not identify Explorer's desktop.");
            watch.Restart();
            var icons=ShellLayout.Read(tree.List);
            Say($"View entries: {icons.Items.Count}, spacing={icons.Spacing}, elapsed={watch.ElapsedMilliseconds}ms");
            var mapped = icons.Items.Where(x=>apps.Any(a=>a.Path.Equals(x.File,StringComparison.OrdinalIgnoreCase))).ToArray();
            Say($"App items matched by canonical path: {mapped.Length}");
            foreach(var item in icons.Items.Take(25)) Say((mapped.Contains(item) ? "App " : "Other ")+item.Bounds.ToString());
            foreach(var s in Screen.AllScreens) Say($"{s.DeviceName}: {icons.Items.Count(i=>s.Bounds.Contains(i.Bounds.Location))} items, {mapped.Count(i=>s.Bounds.Contains(i.Bounds.Location))} apps");
            return 0;
        }
        catch (Exception e) { Say(e.ToString()); return 1; }
        finally { File.WriteAllText(file,text.ToString()); }
    }
}
