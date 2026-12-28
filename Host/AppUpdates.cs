using Microsoft.Win32;

namespace Lotus;

internal sealed class UpdatePreference(string keyPath=@"Software\YichiSishi")
{
    const string Name="AutomaticUpdates";
    public bool Read()
    {
        try{using var key=Registry.CurrentUser.OpenSubKey(keyPath);return key?.GetValue(Name) is 1;}
        catch(Exception e) when(e is IOException or UnauthorizedAccessException or System.Security.SecurityException){return false;}
    }
    public bool Write(bool enable)
    {
        try{
            using var key=Registry.CurrentUser.CreateSubKey(keyPath);
            key.SetValue(Name,enable?1:0,RegistryValueKind.DWord);
            return Read()==enable;
        }catch(Exception e) when(e is IOException or UnauthorizedAccessException or System.Security.SecurityException){return false;}
    }
}

// Owned by the interactive window only. Render tests, desktop probes and the
// web wallpaper never schedule a network request or change the preference.
internal sealed class AppUpdates : IDisposable
{
    readonly UpdatePreference preference;
    readonly GitHubReleases feed;
    readonly bool packaged=UpdateInstaller.Packaged;
    readonly Func<Task<string>> prepare;
    readonly Func<int> screen;
    readonly Action restart;
    readonly Action<object> notify;
    CancellationTokenSource? operation;
    ReleasePackage? candidate;
    bool automatic,disposed;
    string status="从 GitHub 检查正式版。";
    int percent=-1;
    long due=Environment.TickCount64+20000;
    public bool Installing {get;private set;}
    public AppUpdates(Action<object> notify,Func<Task<string>> prepare,Func<int> screen,Action restart,
        GitHubReleases? feed=null,UpdatePreference? preference=null)
    {
        this.notify=notify;this.prepare=prepare;this.screen=screen;this.restart=restart;
        this.feed=feed??GitHubReleases.Official;this.preference=preference??new();
        automatic=packaged&&this.preference.Read();
    }
    public void Publish()
    {
        if(!disposed)notify(new{kind="updates",version=GitHubReleases.Current,automatic,packaged,status,percent,
            action=Installing?"wait":operation!=null?"cancel":candidate!=null?"install":"check"});
    }
    public void Tick()
    {
        if(automatic&&operation==null&&Environment.TickCount64>=due)_=RunAsync(true);
    }
    public void SetAuto(bool enable)
    {
        if(!packaged||Installing){Publish();return;}
        if(!preference.Write(enable)){status="未能保存自动更新设置。";Publish();return;}
        automatic=enable;
        if(enable)due=Environment.TickCount64;
        else operation?.Cancel();
        Publish();
    }
    public void Command(string? command)
    {
        if(Installing||disposed)return;
        if(command=="cancel"){operation?.Cancel();return;}
        if(operation!=null)return;
        if(command=="check")_=RunAsync(false);
        if(command=="install"&&candidate!=null)_=RunAsync(true,candidate);
    }
    void Report(string message,int progress=-1)
    {
        status=message;percent=progress;Publish();
    }
    async Task RunAsync(bool install,ReleasePackage? package=null)
    {
        using var op=operation=new CancellationTokenSource();
        var token=op.Token;
        due=Environment.TickCount64+(long)TimeSpan.FromDays(1).TotalMilliseconds;
        string? pending=null;
        bool replaced=false;
        try{
            if(package==null){
                candidate=null;
                Report("正在检查 GitHub 正式版…");
                package=await feed.LatestAsync(token);
            }
            token.ThrowIfCancellationRequested();
            if(!package.NewerThan(GitHubReleases.Current)){
                status=$"没有可用更新。最新正式版为 {package.Tag}。";return;
            }
            if(!packaged){status=$"发现 {package.Tag}，请使用单文件发布版更新。";return;}
            if(!install){
                candidate=package;
                status=$"发现 {package.Tag} · {package.Size/1048576.0:F1} MB，安装后会重启鱼池。";
                return;
            }
            // A cancelled/failed install must be able to pick up a corrected release.
            candidate=null;
            string target=Application.ExecutablePath;
            string path=target+"."+Guid.NewGuid().ToString("N")+".download";
            Report($"正在下载 {package.Tag}…",0);
            await using(var stream=new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.None,81920,true)){
                pending=path;
                var progress=new Progress<int>(n=>{
                    if(operation==op&&percent>=0&&!op.IsCancellationRequested)Report($"正在下载 {package.Tag} · {n}%",n);
                });
                await feed.DownloadAsync(package,stream,progress,token);
            }
            Report("正在保存鱼池…");
            while(true){
                token.ThrowIfCancellationRequested();
                string result=await prepare();
                if(result=="ready")break;
                if(result!="busy")throw new UpdateError("鱼池未能保存，本次更新已取消。");
                if(!status.StartsWith("等待"))Report("等待你完成当前操作后再安装，可取消本次更新。");
                await Task.Delay(2000,token);
            }
            token.ThrowIfCancellationRequested();
            Installing=true;Report("正在校验并安装，鱼池即将重启…");
            await UpdateInstaller.InstallAsync(package,pending,screen(),token);
            replaced=true;
        }catch(OperationCanceledException){
            status=op.IsCancellationRequested?"已取消本次更新。":"连接 GitHub 超时，请稍后重试。";
        }catch(UpdateError e){status=e.Message;}
        catch(HttpRequestException){status="未能连接 GitHub，请检查网络后重试。";}
        catch(Exception e) when(e is UnauthorizedAccessException or IOException){
            status="无法写入程序目录，请检查可用空间及文件夹权限。";
        }catch(Exception){status="无法完成更新，请稍后重试。";}
        finally{
            if(pending!=null&&!replaced){
                try{File.Delete(pending);}catch(Exception e) when(e is IOException or UnauthorizedAccessException){ }
            }
            operation=null;percent=-1;Installing=false;
            if(!replaced)Publish();
        }
        if(replaced&&!disposed)restart();
    }
    public void Dispose(){disposed=true;operation?.Cancel();}
}
