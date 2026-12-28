using System.Diagnostics;
using System.Text;
using System.Text.Json;
using Microsoft.Win32;
using Timer = System.Windows.Forms.Timer;

namespace Lotus;
internal sealed class LotusWindow : Form
{
    readonly PondView view=new();
    readonly DesktopApps catalogue=new();
    readonly LoginStartup startup=new();
    readonly AppUpdates? updates;
    readonly TaskbarGlass? taskbar;
    readonly NotifyIcon tray;
    readonly Timer pulse=new(){Interval=820};
    readonly List<FileSystemWatcher> watchers=[];
    readonly string? probe;
    readonly StringBuilder notes=new();
    readonly EventWaitHandle? recall,quit;
    readonly bool direct;
    readonly int requestedScreen;
    DesktopLayer? layer;
    WaterApp[] apps=[];
    bool loaded,ready,scanning,applying,bubblesOff,exiting,occluded,atLogin;
    long refreshAfter,launchAfter;
    string? screenId;
    int beat;
    public int Outcome {get;private set;}
    static Screen MainScreen=>Screen.PrimaryScreen??Screen.AllScreens[0];
    protected override bool ShowWithoutActivation=>probe!=null||direct;
    public LotusWindow(string[] args,EventWaitHandle? recall=null,EventWaitHandle? quit=null)
    {
        this.recall=recall;this.quit=quit;
        if(args.Length>1&&args[0]=="--probe"){
            probe=Path.GetFullPath(args[1]);
            Directory.CreateDirectory(probe);
            Outcome=2;
        }
        direct=probe==null&&!args.Contains("--window");
        if(probe==null)taskbar=new TaskbarGlass(view.Send);
        if(probe==null)updates=new AppUpdates(view.Send,view.PrepareUpdate,
            ()=>layer==null?-1:Math.Max(0,Array.FindIndex(Screen.AllScreens,s=>s.DeviceName==screenId)),Close);
        atLogin=direct&&args.Contains(LoginStartup.Switch);
        requestedScreen=direct&&args.Length>1&&int.TryParse(args[1],out var index)?index:-1;
        Text="一池四时  ·  桌面观鱼";
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath)??SystemIcons.Application;
        AutoScaleMode=AutoScaleMode.None;BackColor=Color.FromArgb(28,70,65);
        StartPosition=FormStartPosition.Manual;
        MinimumSize=new Size(360,435);
        ResizeWindow();
        Controls.Add(view);
        if(probe!=null||direct){ShowInTaskbar=false;Location=new Point(-10500,-10500);}
        tray=new NotifyIcon(){Icon=Icon,Text="一池四时 · 双击回到窗口",Visible=probe==null};
        tray.DoubleClick+=(_,_)=>Preview();
        BuildTray();
        view.Received+=Receive;
        view.Failed+=t=>Warn(t,true);
        pulse.Tick+=(_,_)=>Pulse();
        SystemEvents.DisplaySettingsChanged+=DisplayChanged;
        if(probe==null)foreach (var root in DesktopApps.Roots) {
            try {
                var watch=new FileSystemWatcher(root) {IncludeSubdirectories=false,NotifyFilter=NotifyFilters.FileName|NotifyFilters.DirectoryName|NotifyFilters.LastWrite|NotifyFilters.Attributes};
                watch.Created+=Changed;watch.Renamed+=Changed;watch.Deleted+=Changed;watch.Changed+=Changed;
                watch.EnableRaisingEvents=true;
                watchers.Add(watch);
            }catch{ }
        }
    }
    void ResizeWindow()
    {
        if(WindowState!=FormWindowState.Normal)WindowState=FormWindowState.Normal;
        var screen=IsHandleCreated&&Visible&&Location.X>-8000?Screen.FromControl(this):MainScreen;
        var rect=screen.WorkingArea;
        int h=(int)Math.Min(rect.Height*.77,rect.Width*.81*9/16);
        int w=(int)Math.Round(h*16.0/9);
        ClientSize=new Size(w,h);
        Location=new Point(rect.Left+(rect.Width-Width)/2,rect.Top+(rect.Height-Height)/2);
    }
    protected override async void OnShown(EventArgs e)
    {
        base.OnShown(e);
        try {
            pulse.Start();
            if(probe!=null)_=Watchdog();
            var scan=RefreshAsync();
            await view.LoadAsync(probe!=null?"?probe=1":"",probe!=null);
            await scan;
        } catch (Exception ex){Warn("无法载入本地水景。\n"+ex.Message,true);}
    }
    async Task Watchdog(){
        await Task.Delay(55000);
        if(!exiting&&probe!=null&&Outcome==2)EndProbe(false,"Timeout");
    }
    void DisplayChanged(object? sender, EventArgs e)
    {
        if(!exiting && IsHandleCreated) BeginInvoke(()=>{
            if(layer==null||exiting)return;
            var id=screenId;
            var s=Screen.AllScreens.FirstOrDefault(x=>x.DeviceName==id)??MainScreen;
            _=Apply(s);
        });
    }
    void Changed(object? sender,FileSystemEventArgs e)=>Interlocked.Exchange(ref refreshAfter,Environment.TickCount64+700);
    async Task RefreshAsync()
    {
        if(scanning||exiting)return;
        scanning=true;
        try
        {
            var next=await Task.Run(()=>catalogue.Scan());
            if(exiting||IsDisposed)return;
            apps=next;loaded=true;
            PublishApps();
        }
        catch (Exception e){Warn("本次未能刷新应用，已保留原桌面。\n"+e.Message,layer!=null);}
        finally {scanning=false;}
    }
    void PublishApps()
    {
        if(!loaded||!ready||exiting)return;
        view.Send(new{kind="apps",apps=apps.Select(v=>v.ToView())});
        if(first){
            first=false;
            if(probe!=null)_=CheckDesktop();
            else if(atLogin)_=StartAtLogin();
            else if(direct){
                var screens=Screen.AllScreens;
                _=Apply(requestedScreen>=0&&requestedScreen<screens.Length?screens[requestedScreen]:MainScreen);
            }
        }
    }
    async Task StartAtLogin()
    {
        // Explorer and monitor configuration can still be loading at logon.
        // Keep the hidden window responsive, and let any manual action win.
        for(int retry=0;retry<24&&atLogin&&!exiting;retry++){
            if(DesktopTree.Find().Valid){
                await Apply(MainScreen,login:true);
                if(layer!=null){atLogin=false;return;}
            }
            await Task.Delay(1250);
        }
        if(atLogin&&!exiting){
            atLogin=false;
            tray.ShowBalloonTip(4500,"一池四时","桌面尚未就绪。可右击托盘锦鲤，选择铺到主屏。",ToolTipIcon.Info);
        }
    }
    void SendStartup(bool? enabled=null)
    {
        var (status,message)=enabled.HasValue?startup.Set(enabled.Value):(startup.Read(),"");
        if(ready)view.Send(new{kind="startup",enabled=status.Enabled,available=status.CanChange,hint=status.Hint,message});
    }
    bool first=true;
    void Receive(JsonElement m)
    {
        if(exiting)return;
        string? StringField(string k)=>m.TryGetProperty(k,out var v)&&v.ValueKind==JsonValueKind.String?v.GetString():null;
        try{
            switch(StringField("kind")){
                case "ready":
                    bubblesOff=StringField("mode")=="off"; ready=true;
                    taskbar?.Set(m.TryGetProperty("taskbarGlass",out var glass)&&glass.ValueKind==JsonValueKind.True);
                    if(probe==null){SendStartup();updates?.Publish();}
                    if(layer!=null) layer.SendLayout();
                    PublishApps();BuildTray();break;
                case "error":Warn(StringField("error")??"渲染出错",true);break;
                case "appMode":
                    bubblesOff=StringField("mode")=="off";
                    BuildTray();break;
                case "metric":if(probe!=null)Report(m);break;
                case "getStartup" when probe==null:SendStartup();break;
                case "setTaskbarGlass" when taskbar!=null:
                    if(Native.RecentUserInput()&&m.TryGetProperty("enabled",out var on)&&
                       on.ValueKind is JsonValueKind.True or JsonValueKind.False)taskbar.Set(on.GetBoolean());
                    else taskbar.Publish();
                    layer?.SendLayout(changesOnly:true);
                    break;
                case "update" when updates!=null:
                    if(Native.RecentUserInput())updates.Command(StringField("action"));
                    else updates.Publish();
                    break;
                case "setAutoUpdate" when updates!=null:
                    if(Native.RecentUserInput()&&m.TryGetProperty("enabled",out var auto)&&
                       auto.ValueKind is JsonValueKind.True or JsonValueKind.False)updates.SetAuto(auto.GetBoolean());
                    else updates.Publish();
                    break;
                case "setStartup" when probe==null:
                    if(Native.RecentUserInput()&&m.TryGetProperty("enabled",out var state)&&
                       state.ValueKind is JsonValueKind.True or JsonValueKind.False)SendStartup(state.GetBoolean());
                    else SendStartup();
                    break;
                case "apply" when probe==null && Native.RecentUserInput():
                    _=Apply(Screen.FromControl(this));break;
                case "exit" when probe==null && Native.RecentUserInput(): Close();break;
                case "preview" when probe==null:Preview();break;
                case "typing" when probe==null && layer!=null && Native.RecentUserInput():
                    if(!view.ContainsFocus)view.Focus();
                    break;
                case "desktopMenu" when probe==null && Native.RecentUserInput():layer?.Context();break;
                case "launch" when probe==null && Native.RecentUserInput():
                    var item=apps.FirstOrDefault(a=>a.Key==StringField("id"));
                    if(item==null||Environment.TickCount64<launchAfter)return;
                    launchAfter=Environment.TickCount64+700;
                    if(!DesktopApps.Launch(item)){
                        Note("这个快捷方式已变化或无法打开，正在刷新。");_=RefreshAsync();
                    }
                    break;
            }
        }catch(Exception ex){Warn(ex.Message,layer!=null);}
    }
    void Note(string text)=>view.Send(new{kind="note",text});
    void Warn(string text,bool recover)
    {
        if(exiting)return;
        if(probe!=null){EndProbe(false,text);return;}
        if(recover)Preview();
        if(ready)Note(text);
        else MessageBox.Show(this,text,"一池四时",MessageBoxButtons.OK,MessageBoxIcon.Information);
    }
    void ActionOnView(string what,int index=0)=>view.Send(new{kind="action",what,index});
    void BuildTray()
    {
        if(exiting||probe!=null)return;
        var previous=tray.ContextMenuStrip;
        var menu=new ContextMenuStrip{ShowImageMargin=false,ShowCheckMargin=true,Font=new Font("Microsoft YaHei UI",9.4f),Padding=new Padding(4)};
        void Entry(string label,Action action){
            var item=menu.Items.Add(label);item.Padding=new Padding(9,4,9,4);
            item.Click+=(_,_)=>action();
        }
        Entry("一池四时　回到窗口",()=>Preview());
        var screens=Screen.AllScreens;
        foreach(var s in screens){
            string mark=s.Primary?"主屏":"副屏";
            Entry($"铺到{mark}　{s.Bounds.Width} × {s.Bounds.Height}",()=>_=Apply(s));
        }
        menu.Items.Add(new ToolStripSeparator());
        Entry("打开鱼池",()=>ActionOnView("openFish"));
        Entry("打开桌面文件夹",()=>{
            var path=Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
            if(Directory.Exists(path)) Process.Start(new ProcessStartInfo(path){UseShellExecute=true});
        });
        Entry("整理 / 放开应用",()=>ActionOnView("grid"));
        Entry(bubblesOff?"显示应用气泡":"隐藏应用气泡",()=>ActionOnView("restore"));
        var seasons=new ToolStripMenuItem("切换四季");
        foreach(var pair in new (string Label,int Id)[]{("桃溪初晴",0),("夏山听泉",1),("枫渡斜阳",2),("寒江暮雪",3),("跟随月份",-1),("四季轮转",-2)})
            seasons.DropDownItems.Add(pair.Label,null,(_,_)=>ActionOnView("season",pair.Id));
        menu.Items.Add(seasons);menu.Items.Add(new ToolStripSeparator());
        var start=new ToolStripMenuItem("开机自启"){Padding=new Padding(9,4,9,4)};
        menu.Opening+=(_,_)=>{
            var state=startup.Read();
            start.Checked=state.Enabled;start.Enabled=state.CanChange;start.ToolTipText=state.Hint;
        };
        start.Click+=(_,_)=>SendStartup(!start.Checked);
        menu.Items.Add(start);
        Entry("退出并还原桌面",()=>Close());
        tray.ContextMenuStrip=menu;
        if(previous!=null&&IsHandleCreated)BeginInvoke(previous.Dispose);
    }
    async Task Apply(Screen screen,bool login=false)
    {
        if(!login)atLogin=false;
        if(exiting||applying)return;
        if(!ready||!loaded){Note("正在读取应用图标，请稍后再试。");return;}
        applying=true;
        try{
            layer?.Dispose();
            layer=new DesktopLayer(screen,view,this,taskbar);screenId=screen.DeviceName;
            layer.Attach();
            Hide();
            await Task.Delay(220);
            if(layer==null||exiting)return;
            layer.VerifyOrder();
            if(!view.Visible||view.ClientSize.Width<64)throw new InvalidOperationException("桌面窗口不可见，已退回预览。");
            if(probe==null&&!login){
                tray.ShowBalloonTip(3400,"一池四时","点小屋逛鱼市，单击鱼互动，双击水下空白处投食。右击托盘鱼图标可退出。",ToolTipIcon.Info);
            }
        }catch(Exception ex){
            if(login){layer?.Dispose();layer=null;}
            else Warn("暂时无法设为壁纸。\n"+ex.Message,true);
        }
        finally {applying=false;}
    }
    void Preview()
    {
        if(exiting)return;
        atLogin=false;
        layer?.Dispose();layer=null;screenId=null;
        if(probe!=null)return;
        if(!ShowInTaskbar)ShowInTaskbar=true;
        if(!Screen.AllScreens.Any(s=>s.WorkingArea.IntersectsWith(Bounds)))ResizeWindow();
        if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;
        Show();Activate();Native.SetForegroundWindow(Handle);
        view.Send(new{kind="visibility",covered=false});
        occluded=false;
    }
    void Pulse()
    {
        try{
            if(exiting)return;
            if(quit?.WaitOne(0)==true){Close();return;}
            if(recall?.WaitOne(0)==true){
                if(layer!=null)ActionOnView("openFish");
                else if(ready&&loaded)_=Apply(MainScreen);
                return;
            }
            if(!ready||applying)return;
            if(loaded&&!atLogin)updates?.Tick();
            ++beat;
            if(beat%2==0){
                taskbar?.Refresh();
                layer?.VerifyOrder();
                layer?.SendLayout(changesOnly:true);
            }
            long refresh=Interlocked.Read(ref refreshAfter);
            if(!scanning&&refresh!=0&&Environment.TickCount64>refresh&&Interlocked.CompareExchange(ref refreshAfter,0,refresh)==refresh)
                _=RefreshAsync();
            bool hide=probe==null && (layer!=null ? Native.Covered(layer.Screen) : WindowState==FormWindowState.Minimized);
            if(hide!=occluded){occluded=hide;view.Send(new{kind="visibility",covered=hide});}
        }catch(Exception ex){Warn("桌面状态改变，已退回窗口。\n"+ex.Message,true);}
    }
    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        if(updates?.Installing==true&&e.CloseReason==CloseReason.UserClosing){e.Cancel=true;return;}
        exiting=true;pulse.Stop();
        taskbar?.Dispose();
        updates?.Dispose();
        SystemEvents.DisplaySettingsChanged-=DisplayChanged;
        foreach(var watch in watchers)watch.Dispose();
        tray.Visible=false;
        if(ready&&!view.IsDisposed)ActionOnView("flush");
        layer?.Dispose();layer=null;
        base.OnFormClosing(e);
    }
    protected override void Dispose(bool disposing)
    {
        if(disposing){taskbar?.Dispose();tray.ContextMenuStrip?.Dispose();tray.Dispose();pulse.Dispose();}
        base.Dispose(disposing);
    }
    int reports,weatherFrames;bool measured;
    void Report(JsonElement m){
        reports++;notes.AppendLine(m.GetRawText());
        if(m.GetProperty("desktop").GetBoolean()&&m.GetProperty("webgl").GetInt32()==0){
            var buffer=m.GetProperty("buffer");
            if(Math.Abs(buffer[0].GetInt32()-MainScreen.Bounds.Width)<2&&Math.Abs(buffer[1].GetInt32()-MainScreen.Bounds.Height)<2
                && m.GetProperty("flakes").GetInt32()>0&&m.GetProperty("pack").GetDouble()>.001){
                measured=true;weatherFrames=m.GetProperty("frames").GetInt32();
            }
        }
    }
    void EndProbe(bool ok,string note)
    {
        if(probe==null||exiting||Outcome!=2)return;
        notes.AppendLine(note);
        Outcome=ok?0:1;
        File.WriteAllText(Path.Combine(probe,"desktop.log"),notes.ToString());
        BeginInvoke(Close);
    }
    async Task CheckDesktop()
    {
        if(probe==null)return;
        try{
            var tree=DesktopTree.Find();
            var before=ShellLayout.Read(tree.List);
            bool wasVisible=Native.IsWindowVisible(tree.List);
            notes.AppendLine($"Explorer before: {Native.Describe(tree.List)}");
            notes.AppendLine($"Read {before.Items.Count} items, {apps.Length} eligible applications, {before.Items.Count-apps.Length} other icons covered");
            await Task.Delay(550);
            if(exiting)return;
            await Apply(MainScreen);
            if(exiting||layer==null)return;
            ActionOnView("season",3);
            await Task.Delay(7580);
            if(exiting||layer==null)return;
            var r=layer.Surface.Handle;
            notes.AppendLine($"Own surface: {Native.Describe(r)}\nOwn browser: {Native.Describe(view.Handle)}\nParent: {Native.Describe(Native.GetParent(r))}\nBehind: {Native.Describe(Native.GetWindow(r,2))}");
            bool valid=layer.Healthy&&Native.GetWindowRect(r,out var box)&&box.Bounds==MainScreen.Bounds&&Native.IsWindowVisible(view.Handle)
                &&layer.InFrontOfIcons()&&layer.Surface.Region==null&&view.Region==null;
            notes.AppendLine($"Single uncut surface above all stationary icons={layer.InFrontOfIcons()} | Region is null={layer.Surface.Region==null}");
            if(valid){
                await using var image=File.Create(Path.Combine(probe,"own-surface.png"));await view.SaveFrame(image);
            }
            layer.Dispose();layer=null;
            await Task.Delay(340);
            var after=ShellLayout.Read(tree.List);
            bool intact=before.Items.SequenceEqual(after.Items)&&Native.IsWindowVisible(tree.List)==wasVisible;
            notes.AppendLine($"Surface valid={valid} | Returned to preview={view.Parent==this} | Shell layout unchanged={intact} | Metrics={reports}");
            EndProbe(valid&&intact&&view.Parent==this&&measured&&weatherFrames>5,$"Full resolution, real-time snow and deposition={measured}, rendered through frame {weatherFrames}");
        }
        catch(Exception e){EndProbe(false,e.ToString());}
    }
}
