// Alternate entry point compiled only by CheckUpdates.ps1. It has no window,
// real aquarium, desktop hook, login preference or public release endpoint
// in the simulated update path. A separate opt-in test verifies a real download.
using Microsoft.Win32;
using System.Net;
using System.Security.Cryptography;
using System.Text.Json;

namespace Lotus;

internal static class UpdateSimulation
{
    static readonly string Root=AppContext.BaseDirectory;
    static readonly string Log=Path.Combine(Root,"update.log");
    static void Check(bool ok,string text)
    {
        if(!ok)throw new Exception(text);
        File.AppendAllText(Log,"PASS  "+text+Environment.NewLine);
    }
    static async Task Reject(Func<Task> act,string text)
    {
        try{await act();}
        catch(UpdateError){Check(true,text);return;}
        throw new Exception("Accepted "+text);
    }
    static string Hash(string file){
        using var input=File.OpenRead(file);
        return Convert.ToHexString(SHA256.HashData(input));
    }
    sealed class FakeGitHub(string file) : HttpMessageHandler
    {
        const string Project="https://github.com/gao552/YiChiSiJi/releases/";
        const string Name="YichiSishi-v0.0.2-win-x64.exe";
        const string URL=Project+"download/v0.0.2/"+Name;
        public readonly string Digest=Hash(file);
        public string Scenario="";
        public int Requests;
        public JsonElement Metadata()=>JsonSerializer.SerializeToElement(new {
            draft=Scenario=="draft",prerelease=Scenario=="preview",tag_name=Scenario=="tag"?"v0.0.2-preview":"v0.0.2",
            html_url=Project+"tag/v0.0.2",
            assets=new[]{new {name=Scenario=="file"?"Another.exe":Name,state="uploaded",
                browser_download_url=Scenario=="origin"?"https://example.invalid/upload":URL,
                digest=Scenario=="missing"?null:"sha256:"+(Scenario=="bad"?new string('0',64):Digest),
                size=Scenario=="large"?GitHubReleases.MaxBytes+1:new FileInfo(file).Length}}
        });
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken token)
        {
            Requests++;
            if(request.RequestUri!.AbsoluteUri==GitHubReleases.Latest){
                if(Scenario=="offline")throw new HttpRequestException();
                if(Scenario is "limited" or "public" or "neighbor" or "different-project")
                    return Task.FromResult(new HttpResponseMessage(HttpStatusCode.TooManyRequests));
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK){Content=new StringContent(Metadata().GetRawText())});
            }
            if(request.RequestUri.AbsoluteUri==Project+"latest"){
                if(Scenario=="limited")return Task.FromResult(new HttpResponseMessage(HttpStatusCode.TooManyRequests));
                var redirect=new HttpResponseMessage(HttpStatusCode.Found);
                redirect.Headers.Location=new Uri(Project+"tag/v0.0.2");return Task.FromResult(redirect);
            }
            if(request.RequestUri.AbsoluteUri==Project+"tag/v0.0.2")
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK){Content=new StringContent(
                    Scenario=="different-project"?"another repo":"<meta name=\"octolytics-dimension-repository_id\" content=\"1513869342\" />")});
            if(request.RequestUri.AbsoluteUri==Project+"expanded_assets/v0.0.2"){
                string row="<li><a href=\""+new Uri(URL).AbsolutePath+"\">link</a>"+
                    (Scenario=="neighbor"?"</li><li>":"")+"<clipboard-copy id=\"clipboard-button-sha256:"+Digest+"\"></li>";
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK){Content=new StringContent(row)});
            }
            if(request.RequestUri.AbsoluteUri!=URL)throw new Exception("Unexpected URL");
            if(request.Method==HttpMethod.Head){
                var head=new HttpResponseMessage(HttpStatusCode.OK);
                head.Content.Headers.ContentLength=new FileInfo(file).Length;
                return Task.FromResult(head);
            }
            if(Scenario=="delay")return Wait(token);
            if(Scenario=="redirect"){
                var redir=new HttpResponseMessage(HttpStatusCode.Found);
                redir.Headers.Location=new Uri("https://release-assets.githubusercontent.com.example.invalid/download");
                return Task.FromResult(redir);
            }
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK){
                Content=Scenario=="short"?new ByteArrayContent([1,2,3]):new StreamContent(File.OpenRead(file))});
        }
        static async Task<HttpResponseMessage> Wait(CancellationToken token){
            await Task.Delay(Timeout.Infinite,token);throw new Exception();
        }
    }
    static async Task VerifyDownload()
    {
        var feed=GitHubReleases.Official;
        var package=await feed.LatestAsync(default);
        using var limit=new CancellationTokenSource(TimeSpan.FromSeconds(35));
        Check(package==await feed.FromPageAsync(limit.Token),"GitHub public release page and updater agree");
        string pending=Path.Combine(Root,"official-"+Guid.NewGuid().ToString("N")+".download");
        try{
            await using(var file=new FileStream(pending,FileMode.CreateNew,FileAccess.Write,FileShare.None,81920,true))
                await feed.DownloadAsync(package,file,new Progress<int>(),default);
            await GitHubReleases.VerifyAsync(package,pending,default);
            Check(true,$"Real release {package.Tag}, {package.Size} bytes, SHA-256 {package.Sha256}, product and version match");
        }finally{File.Delete(pending);}
    }
    static async Task Simulate(string source,string key)
    {
        string self=Application.ExecutablePath,original=Hash(self);
        Check(UpdateInstaller.Packaged&&GitHubReleases.Current=="0.0.1","isolated single-file test build");
        var pref=new UpdatePreference(key);
        Check(!pref.Read()&&Registry.CurrentUser.OpenSubKey(key)==null,"automatic updates default off");
        var http=new FakeGitHub(source);
        using var client=new HttpClient(http);
        var feed=new GitHubReleases(client);
        var newer=GitHubReleases.Parse(http.Metadata());
        Check(newer.NewerThan("0.0.1")&&newer.NewerThan("0.0.2-preview.2+abc")&&
            !newer.NewerThan("0.0.2")&&!newer.NewerThan("0.1.0")&&!newer.NewerThan("0.0.10"),"stable ordering and no downgrade");
        foreach(string invalid in new[]{"draft","preview","tag","file","origin","missing","large","limited","neighbor","different-project"}){
            http.Scenario=invalid;
            await Reject(()=>feed.LatestAsync(default),"reject "+invalid);
        }
        http.Scenario="public";
        Check(newer==await feed.LatestAsync(default),"check the same official file even when the API is limited");
        foreach(string invalid in new[]{"redirect","short"}){
            http.Scenario=invalid;
            await Reject(()=>feed.DownloadAsync(newer,Stream.Null,new Progress<int>(),default),"reject "+invalid);
        }
        await Reject(()=>GitHubReleases.VerifyAsync(newer with{Version=new Version(0,1,3)},source,default),"reject mismatched file version");
        string test=Path.Combine(Root,"rollback.tmp");
        using(var writer=new StreamWriter(new FileStream(self+".previous",FileMode.CreateNew)))writer.Write("unrelated");
        await Reject(()=>UpdateInstaller.ReplaceAsync(self,test,()=>Task.CompletedTask),"do not overwrite an unrelated backup");
        Check(File.ReadAllText(self+".previous")=="unrelated","existing non-program file preserved");
        File.Delete(self+".previous");
        File.Copy(source,test);
        await Reject(()=>UpdateInstaller.ReplaceAsync(self,test,()=>throw new IOException()),"startup failure triggers rollback");
        Check(Hash(self)==original&&(!File.Exists(test)||Hash(test)==http.Digest),"running file restored byte for byte");
        File.Delete(test);
        int before=http.Requests;
        var done=new TaskCompletionSource<string>(TaskCreationOptions.RunContinuationsAsynchronously);
        string save="ready";
        void Status(object value){
            var report=JsonSerializer.SerializeToElement(value);
            if(report.GetProperty("action").GetString() is "check" or "install")
                done.TrySetResult(report.GetProperty("status").GetString()!);
        }
        int saves=0;
        Task<string> Prepare(){
            saves++;return Task.FromResult(save=="busy"&&saves>1?"ready":save);
        }
        using var app=new AppUpdates(Status,Prepare,()=>1,()=>done.TrySetResult("restart"),feed,pref);
        app.Tick();app.Publish();
        Check(http.Requests==before,"no request when automatic updates are off");
        async Task<string> Run(string scenario,string command,bool cancel=false){
            http.Scenario=scenario;
            done=new(TaskCreationOptions.RunContinuationsAsynchronously);
            if(command=="tick")app.Tick();else app.Command(command);
            if(cancel)app.Command("cancel");
            return await done.Task.WaitAsync(TimeSpan.FromSeconds(45));
        }
        Check((await Run("offline","check")).Contains("网络"),"offline check reports error");
        Check((await Run("","check")).Contains("发现 v0.0.2")&&Hash(self)==original,"manual check leaves current version running");
        Check((await Run("delay","install",true)).Contains("取消"),"cancel active download");
        save="failed";
        Check((await Run("","check")).Contains("发现 v0.0.2"),"retry check after cancellation");
        Check((await Run("","install")).Contains("未能保存")&&Hash(self)==original,"fail closed if the pond save fails");
        save="ready";
        await Run("bad","check");
        Check((await Run("bad","install")).Contains("SHA-256")&&Hash(self)==original,"corrupt package cannot replace program");
        Check(!Directory.EnumerateFiles(Root,"*.download").Any(),"temporary downloads cleaned");
        app.SetAuto(true);
        Check(new UpdatePreference(key).Read(),"automatic preference persists outside fish saves");
        app.SetAuto(false);Check(!pref.Read(),"automatic updates can be disabled");
        app.SetAuto(true);
        // Repeat the update with a genuine previous package already present.
        if(!File.Exists(self+".previous"))File.Copy(self,self+".previous");
        saves=0;save="busy";
        var outcome=await Run("","tick");
        Check(outcome=="restart","automatic install and handoff ("+outcome+")");
        Check(saves==2,"automatic updates wait for active pond interactions");
        Check(Hash(self)==http.Digest&&Hash(self+".previous")==original,"new image installed with old version backed up");
    }
    [STAThread]
    public static int Main(string[] args)
    {
        try{
            if(args.FirstOrDefault()==UpdateInstaller.Switch){
                if(!UpdateInstaller.Resume(args,out var restart))return 3;
                Check(GitHubReleases.Current=="0.0.2"&&restart.SequenceEqual(["--screen","1"]),"successor loaded after parent exited, monitor selection retained");
                File.WriteAllText(Path.Combine(Root,"resumed.ok"),GitHubReleases.Current);
                return 0;
            }
            if(args is ["--verify-live"]){VerifyDownload().GetAwaiter().GetResult();return 0;}
            if(args is not ["--local",_]||!File.Exists(Path.Combine(Root,"fixture.only")))return 2;
            string key=@"Software\YichiSishiUpdateCheck-"+Guid.NewGuid().ToString("N");
            try{Simulate(args[1],key).GetAwaiter().GetResult();}
            finally{Registry.CurrentUser.DeleteSubKey(key,false);}
            return 0;
        }catch(Exception ex){File.AppendAllText(Log,ex.ToString());return 1;}
    }
}
