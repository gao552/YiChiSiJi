using System.Diagnostics;

namespace Lotus;

internal static class UpdateInstaller
{
    internal const string Switch="--after-update";
    const string Signal=@"Local\YichiSishi.Update.";
    public static bool Packaged=>!File.Exists(Path.Combine(AppContext.BaseDirectory,"Lotus.dll"))&&
        FileVersionInfo.GetVersionInfo(Application.ExecutablePath).ProductName=="一池四时";

    // The application and the fully downloaded file are siblings. Windows
    // replaces the name in one operation and keeps the previous image available.
    internal static async Task ReplaceAsync(string target,string pending,Func<Task> start)
    {
        string backup=target+".previous";
        if(File.Exists(backup)){
            var old=FileVersionInfo.GetVersionInfo(backup);
            if(old.ProductName!="一池四时"||old.OriginalFilename!="Lotus.dll")
                throw new UpdateError("备份文件名已被占用，请移走程序旁的 .previous 文件后重试。");
        }
        // Indexers and antivirus may briefly hold a newly created file.
        for(int retry=0;;retry++){
            try{File.Replace(pending,target,backup);break;}
            catch(IOException ex) when((ex.HResult&0xffff) is 32 or 33&&retry<12&&
                File.Exists(pending)&&File.Exists(target)){
                await Task.Delay(150+retry*50);
            }
        }
        try{await start();}
        catch{
            // ReplaceFile needs write access to its source, which the running
            // old image cannot grant. Renaming it back needs only delete access.
            try{File.Move(backup,target,true);}
            catch(Exception ex) when(ex is IOException or UnauthorizedAccessException){
                // A successor that timed out may also still have the new image mapped.
                string restore=pending+".restore";
                try{
                    File.Copy(backup,restore);
                    File.Replace(restore,target,pending);
                }catch(Exception failure) when(failure is IOException or UnauthorizedAccessException){
                    throw new UpdateError("无法自动还原。旧版保存在程序旁的 .previous 文件中。");
                }
            }
            throw new UpdateError("新版未能正常启动，已还原原程序。");
        }
    }
    public static async Task InstallAsync(ReleasePackage package,string pending,int screen,CancellationToken token)
    {
        string target=Application.ExecutablePath;
        if(!Packaged||!package.NewerThan(GitHubReleases.Current))throw new UpdateError("此版本不能直接安装。");
        await GitHubReleases.VerifyAsync(package,pending,token);
        token.ThrowIfCancellationRequested();
        await ReplaceAsync(target,pending,async ()=>{
            // Windows may resolve the running EXE's version resource from the
            // old mapped image. Check the actual bytes from disk under a lock.
            await using var guard=new FileStream(target,FileMode.Open,FileAccess.Read,FileShare.Read,81920,true);
            await GitHubReleases.VerifyBytesAsync(package,guard,token);
            await StartAsync(target,screen,token);
        });
    }
    internal static async Task StartAsync(string target,int screen,CancellationToken token)
    {
        string nonce=Guid.NewGuid().ToString("N");
        using var signal=new EventWaitHandle(false,EventResetMode.ManualReset,Signal+nonce);
        var start=new ProcessStartInfo(target){
            UseShellExecute=false,WorkingDirectory=Path.GetDirectoryName(target)!,
            ArgumentList={Switch,Environment.ProcessId.ToString(),nonce,screen.ToString()}
        };
        using var child=Process.Start(start)??throw new InvalidOperationException();
        var elapsed=Stopwatch.StartNew();
        while(!signal.WaitOne(0)){
            if(child.HasExited||elapsed.Elapsed>TimeSpan.FromSeconds(30))throw new InvalidOperationException();
            await Task.Delay(100,token);
        }
    }
    // The new process signals that its runtime loaded before the old one
    // leaves. It cannot open the desktop or the save until the parent exits.
    public static bool Resume(string[] args,out string[] restart)
    {
        restart=[];
        if(args.Length!=4||!int.TryParse(args[1],out int pid)||pid<=0||
            !Guid.TryParseExact(args[2],"N",out _)||!int.TryParse(args[3],out int screen)||screen< -1)return false;
        try{
            if(!EventWaitHandle.TryOpenExisting(Signal+args[2],out var signal))return false;
            using(signal)
            using(var parent=Process.GetProcessById(pid)){
                signal.Set();
                if(!parent.WaitForExit(45000)||FileVersionInfo.GetVersionInfo(Application.ExecutablePath)
                    .ProductVersion?.Split('+')[0]!=GitHubReleases.Current)return false;
            }
            restart=screen<0?["--window"]:["--screen",screen.ToString()];
            return true;
        }catch(Exception ex) when(ex is ArgumentException or InvalidOperationException or UnauthorizedAccessException or System.ComponentModel.Win32Exception){return false;}
    }
}
