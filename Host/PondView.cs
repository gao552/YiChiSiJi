using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Text.Json;

namespace Lotus;

internal sealed class PondView : WebView2
{
    const string Domain="lotus-garden.local";
    public event Action<JsonElement>? Received;
    public event Action<string>? Failed;
    public PondView()
    {
        Dock=DockStyle.Fill;
        DefaultBackgroundColor=Color.FromArgb(20,64,60);
        AllowExternalDrop=false;
    }
    internal static bool Trusted(string value) => Uri.TryCreate(value,UriKind.Absolute,out var u) && u.Scheme=="https"
        && u.Host==Domain && u.IsDefaultPort && u.AbsolutePath=="/index.html" && string.IsNullOrEmpty(u.UserInfo);
    public async Task LoadAsync(string query, bool proof=false)
    {
        string location=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"LotusGarden",proof?"ProofWeb":"WebView");
        var options=new CoreWebView2EnvironmentOptions("--disable-features=msEdgeSidebarV2 --disable-background-networking --no-first-run");
        var env=await CoreWebView2Environment.CreateAsync(null,location,options);
        if (IsDisposed) return;
        await EnsureCoreWebView2Async(env);
        if (IsDisposed) return;
        CoreWebView2.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All,CoreWebView2WebResourceRequestSourceKinds.All);
        CoreWebView2.WebResourceRequested+=(_,e)=>{
            var request=e.Request;
            if(request.Method=="GET"&&Uri.TryCreate(request.Uri,UriKind.Absolute,out var u)&&u.Scheme=="https"&&u.Host==Domain&&u.IsDefaultPort){
                string path=u.AbsolutePath.TrimStart('/');
                var src=Gallery.File(path);
                if(src!=null){
                    string type=Path.GetExtension(path).ToLowerInvariant() switch{
                        ".png"=>"image/png",".html"=>"text/html; charset=UTF-8",
                        ".js"=>"application/javascript; charset=UTF-8",".css"=>"text/css; charset=UTF-8",
                        _=>"application/octet-stream"};
                    e.Response=env.CreateWebResourceResponse(src,200,"OK","Content-Type: "+type+"\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff");
                    return;
                }
            }
            e.Response=env.CreateWebResourceResponse(Stream.Null,404,"Not Found","Content-Type: text/plain");
        };
        var settings=CoreWebView2.Settings;
        settings.AreDevToolsEnabled=false; settings.IsZoomControlEnabled=false;
        settings.IsStatusBarEnabled=false; settings.AreDefaultContextMenusEnabled=false;
        settings.AreBrowserAcceleratorKeysEnabled=false;
        settings.AreHostObjectsAllowed=false;settings.IsPasswordAutosaveEnabled=false;
        settings.IsGeneralAutofillEnabled=false;settings.IsSwipeNavigationEnabled=false;
        CoreWebView2.NavigationStarting+=(_,e)=>e.Cancel=!Trusted(e.Uri);
        CoreWebView2.NewWindowRequested+=(_,e)=>e.Handled=true;
        CoreWebView2.DownloadStarting+=(_,e)=>e.Cancel=true;
        CoreWebView2.PermissionRequested+=(_,e)=>e.State=CoreWebView2PermissionState.Deny;
        CoreWebView2.ProcessFailed+=(_,e)=>Failed?.Invoke($"画面进程异常 {e.ProcessFailedKind}");
        CoreWebView2.WebMessageReceived+=(_,e)=>{
            if(!Trusted(e.Source))return;
            try{
                using var doc=JsonDocument.Parse(e.WebMessageAsJson);
                if(doc.RootElement.ValueKind==JsonValueKind.Object&&doc.RootElement.TryGetProperty("kind",out var k)&&k.ValueKind==JsonValueKind.String)
                    Received?.Invoke(doc.RootElement);
            } catch (JsonException) { }
        };
        CoreWebView2.Navigate("https://"+Domain+"/index.html"+query);
    }
    public void Send(object data)
    {
        if(IsDisposed||CoreWebView2 is null||!Trusted(CoreWebView2.Source))return;
        CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(data));
    }
    public async Task<string> PrepareUpdate()
    {
        if(IsDisposed||CoreWebView2 is null||!Trusted(CoreWebView2.Source))return "failed";
        var result=await CoreWebView2.ExecuteScriptAsync("window.pondPrepareUpdate()").WaitAsync(TimeSpan.FromSeconds(5));
        return JsonSerializer.Deserialize<string>(result)??"failed";
    }
    public async Task SaveFrame(Stream output)
    {
        await CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, output);
    }
}

// Offline renderer. Only icons=local requests the read-only icon inventory.
// There is no desktop attachment or app-launch handler in this mode.
internal sealed class RenderTest : Form
{
    readonly PondView view=new();
    readonly string output,query;
    readonly bool withIcons;
    bool sent,done;
    int result=2;
    public static int Run(string[] args) {
        if(args.Length<5) return 2;
        using var win=new RenderTest(args);
        Application.Run(win);
        return win.result;
    }
    RenderTest(string[] args)
    {
        output=Path.GetFullPath(args[1]);Directory.CreateDirectory(Path.GetDirectoryName(output)!);
        query="?proof=1&"+args[4];
        withIcons=query.Contains("icons=local");
        AutoScaleMode=AutoScaleMode.None;
        FormBorderStyle=FormBorderStyle.None;
        ShowInTaskbar=false;StartPosition=FormStartPosition.Manual;
        Bounds=new Rectangle(-11000,-11000,int.Parse(args[2]),int.Parse(args[3]));
        Text="一池四时 · 离线渲染";
        Controls.Add(view);
        view.Failed+=Fail;
        view.Received+=OnMessage;
    }
    protected override bool ShowWithoutActivation=>true;
    protected override async void OnShown(EventArgs e)
    {
        base.OnShown(e);
        try {
            _=TimeoutCheck();
            await view.LoadAsync(query,true);
        } catch(Exception ex) { Fail(ex.ToString()); }
    }
    async Task TimeoutCheck(){await Task.Delay(45_000); if(!done&&!IsDisposed) Fail("渲染超时");}
    void Fail(string text) {
        if(done)return;
        done=true;
        File.WriteAllText(output+".log",text);result=1;BeginInvoke(Close);
    }
    async void OnMessage(JsonElement obj)
    {
        if(done)return;
        var k=obj.GetProperty("kind").GetString();
        if(k=="error"){Fail(obj.GetProperty("error").GetString()??"");return;}
        if(k=="getIcons" && withIcons){
            var list=await Task.Run(()=>new DesktopApps().Scan());view.Send(new {kind="apps",apps=list.Select(a=>a.ToView())});return;
        }
        if(k!="rendered"||sent)return;
        sent=true;
        var message=obj.GetRawText();
        try {
            await Task.Delay(280);
            if(done||IsDisposed)return;
            await using var stream=File.Create(output);
            await view.SaveFrame(stream);
            File.WriteAllText(output+".log",message);done=true;result=0;
            if(!IsDisposed)BeginInvoke(Close);
        }catch(Exception ex){Fail(ex.ToString());}
    }
}
