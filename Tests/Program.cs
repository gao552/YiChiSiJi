using Lotus;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using Microsoft.Win32;

internal static class CheckRunner
{
    static readonly StringBuilder Log=new();
    static void Assert(bool pass,string what)
    {
        Log.AppendLine((pass?"PASS  ":"FAIL  ")+what);
        if(!pass)throw new InvalidOperationException(what);
    }
    static void CheckStartup()
    {
        // Exercise real REG_SZ behavior under an inert, disposable key.
        // These checks never read from or write to Windows' Run list.
        var testKey=@"Software\YichiSishiCheck-"+Guid.NewGuid().ToString("N");
        const string exe=@"C:\Program Files\一池四时\一池四时.exe";
        var app=new LoginStartup(testKey,exe);
        try{
            Assert(app.Read() is {Enabled:false,CanChange:true}&&Registry.CurrentUser.OpenSubKey(testKey)==null,
                "Reading the initial setting never creates a registry entry");
            using var key=Registry.CurrentUser.CreateSubKey(testKey);
            key.SetValue("Keep","unrelated");
            var on=app.Set(true);
            Assert(on.Status is {Enabled:true,CanChange:true}&&
                (string?)key.GetValue(LoginStartup.Name)==$"\"{exe}\" --autostart"&&
                key.GetValueKind(LoginStartup.Name)==RegistryValueKind.String,
                "Quoted path with spaces and non-ASCII characters, plus only the login flag");
            Assert(new LoginStartup(testKey,exe).Read().Enabled&&app.Set(true).Status.Enabled&&key.ValueCount==2,
                "Relaunch reads the same preference and repeated enabling creates only one entry");
            var moved=new LoginStartup(testKey,@"D:\Fish\YichiSishi.exe");
            Assert(moved.Read().Enabled&&moved.Read().Hint!=app.Read().Hint,"A moved copy reports the old location");
            Assert(!moved.Set(false).Status.Enabled&&key.GetValue(LoginStartup.Name)==null&&
                (string?)key.GetValue("Keep")=="unrelated","Disabling removes only the pond's own command");
            Assert(moved.Set(true).Status.Enabled&&((string?)key.GetValue(LoginStartup.Name))?.StartsWith("\"D:\\Fish\\")==true,
                "A moved installation can update its path");
            key.SetValue(LoginStartup.Name,"\"C:\\Another.exe\" --different");
            Assert(!app.Read().CanChange&&!app.Set(true).Status.CanChange&&!app.Set(false).Status.CanChange&&
                (string?)key.GetValue(LoginStartup.Name)=="\"C:\\Another.exe\" --different",
                "An unrelated command under the same value name is preserved");
            key.DeleteValue(LoginStartup.Name);
            var longPath=new LoginStartup(testKey,@"C:\"+new string('a',246)+".exe");
            Assert(!longPath.Set(true).Status.CanChange&&key.ValueCount==1,"Too-long login commands are never truncated");
        }finally{Registry.CurrentUser.DeleteSubKey(testKey,false);}
    }
    [STAThread]
    static int Main(string[] args)
    {
        string marker=Path.Combine(AppContext.BaseDirectory,"activation.ok");
        if(args.Contains("--confirm")){
            File.WriteAllText(marker,DateTime.UtcNow.Ticks.ToString());return 0;
        }
        var root=Path.GetFullPath(args[0]);
        Directory.CreateDirectory(root);
        string workspace=Path.Combine(root,"samples-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(workspace);
        string Filename(string s)=>Path.Combine(workspace,s);
        var controlled=new List<string>();
        void Sample(string name,string content){File.WriteAllText(Filename(name),content);controlled.Add(Filename(name));}
        object engine=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell",true)!)!;
        void Lnk(string name,string target,string args=""){
            var path=Filename(name+".lnk");
            dynamic l=((dynamic)engine).CreateShortcut(path);
            try { l.TargetPath=target;l.Arguments=args;l.WorkingDirectory=workspace;l.Save(); }
            finally {Marshal.FinalReleaseComObject(l);}
            if(!controlled.Contains(path))controlled.Add(path);
        }
        try{
            CheckStartup();
            var prog=Environment.ProcessPath!;
            Assert(DesktopApps.IsProgram(prog,""),"Plain application");
            Assert(DesktopApps.IsProgram(prog,"--launch-from=desktop"),"Ordinary option");
            Assert(!DesktopApps.IsProgram(@"\\pc\share\file.exe",""),"No network program");
            Assert(!DesktopApps.IsProgram(@"C:\Windows\system32\cmd.exe","/k"),"No command host");
            Assert(!DesktopApps.IsProgram(@"C:\Windows\notepad.exe","report.txt"),"No relative document");
            Assert(!DesktopApps.IsProgram(prog,"--read=\"C:\\data\\travel plans.docx\""),"No document argument");
            Assert(!DesktopApps.IsProgram(prog,"--app=https://example.org"),"No website flag");
            Assert(!DesktopApps.IsProgram(prog,"-Foobar=..\\report.txt"),"No relative path flag");
            foreach(var ext in new[]{"txt","pdf","png","docx","md","pptx","xlsx","exe.txt","bat","cmd","js","ps1","url"})
                Sample("随笔."+ext,"sample");
            Sample("网页.url","[InternetShortcut]\r\nURL=https://example.org/thing.pdf");
            Sample("游戏.url","[InternetShortcut]\r\nURL=steam://rungameid/42");
            Sample("多网址.url","[InternetShortcut]\nURL=steam://rungameid/42\nURL=file:///something");
            Sample("带参数.url","[InternetShortcut]\nURL=steam://rungameid/42?flag");
            Sample("程序.exe","not launched");
            Lnk("示例应用",prog,"--confirm");
            Lnk("打开笔记",prog,"\""+Filename("随笔.txt")+"\"");
            Lnk("打开网页",prog,"https://example.org");
            Lnk("文件夹",workspace);
            Lnk("文档",Filename("随笔.pdf"));
            Lnk("脚本",Filename("随笔.bat"));
            Lnk("不存在",Filename("not-found.exe"));
            var scanner=new DesktopApps();var roots=new[]{workspace};
            var keep=scanner.Scan(roots,false);
            Assert(keep.Length==3 && keep.Select(a=>a.Title).ToHashSet().SetEquals(["游戏","程序","示例应用"]),"Only app, executable and strictly formatted Steam game accepted");
            var example=keep.Single(x=>x.Title=="示例应用");
            Assert(!DesktopApps.StillValid(example),"Fixture cannot launch via desktop handler");
            Assert(DesktopApps.CheckIdentity(example,roots),"App identity matches snapshot");
            long before=File.Exists(marker)?long.Parse(File.ReadAllText(marker)):0;
            var start=DesktopApps.StartInfo(example);
            Assert(start.FileName==Filename("示例应用.lnk")&&start.UseShellExecute,"Launch real shortcut retaining its arguments");
            using var p=Process.Start(start);
            p?.WaitForExit(8000);
            for(int i=0;i<30&&!File.Exists(marker);i++)Thread.Sleep(60);
            Assert(File.Exists(marker)&&long.Parse(File.ReadAllText(marker))>before,"Shortcut opened isolated self-test and delivered the canary argument");
            Lnk("示例应用",Filename("随笔.txt"));
            Assert(!DesktopApps.CheckIdentity(example,roots),"Replaced shortcut rejected");
            Assert(scanner.Scan(roots,false).Length==2,"A changed target drops out on rescan");
            Assert(controlled.All(File.Exists),"All sample files remain in place");
            using(var surface=new LayerForm()){
                Assert(surface.Region==null && surface.Opacity==1 && surface.FormBorderStyle==FormBorderStyle.None,
                    "Wallpaper has no document slots or border, even with floating applications turned off");
            }
            Assert(PondView.Trusted("https://lotus-garden.local/index.html?probe=1")
                && !PondView.Trusted("https://lotus-garden.local.evil/index.html") && !PondView.Trusted("file:///index.html")
                && !PondView.Trusted("https://lotus-garden.local/src/pond.js"),"Web bridge locked to the packaged entry page");
            return 0;
        }
        catch(Exception ex){Log.AppendLine(ex.ToString());return 1;}
        finally{
            Marshal.FinalReleaseComObject(engine);
            foreach(var name in controlled){
                if(Path.GetDirectoryName(Path.GetFullPath(name))==workspace && File.Exists(name)) File.Delete(name);
            }
            if(Directory.GetFileSystemEntries(workspace).Length==0)Directory.Delete(workspace,false);
            File.WriteAllText(Path.Combine(root,"checks.log"),Log.ToString());
        }
    }
}
