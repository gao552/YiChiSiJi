using System.Diagnostics;
using System.Net;
using System.Reflection;
using System.Security.Cryptography;
using System.Text.Json;

namespace Lotus;

internal sealed class UpdateError(string message):Exception(message);

internal sealed record ReleasePackage(Version Version,Uri Download,long Size,string Sha256)
{
    public string Tag=>"v"+Version;
    public bool NewerThan(string current)
    {
        string[] parts=current.Split('+')[0].Split('-',2);
        if(!System.Version.TryParse(parts[0],out var installed))return false;
        return Version>installed||Version==installed&&parts.Length==2;
    }
}

// All network access stays in the Windows host. No URL, file path or version
// supplied by a web message is ever used as an update source.
internal sealed class GitHubReleases(HttpClient client)
{
    const string Project="https://github.com/gao552/YiChiSiJi";
    // Pin the numeric repository identity as well as its owner and canonical name.
    internal const string Latest="https://api.github.com/repositories/1513869342/releases/latest";
    internal const long MaxBytes=256L*1024*1024;
    public static readonly string Current=typeof(GitHubReleases).Assembly
        .GetCustomAttribute<AssemblyInformationalVersionAttribute>()!.InformationalVersion.Split('+')[0];
    public static readonly GitHubReleases Official=new(new HttpClient(new HttpClientHandler{
        AllowAutoRedirect=false, UseCookies=false
    }){MaxResponseContentBufferSize=1024*1024,Timeout=Timeout.InfiniteTimeSpan});

    static HttpRequestMessage Request(Uri uri,string accept)
    {
        var r=new HttpRequestMessage(HttpMethod.Get,uri);
        r.Headers.UserAgent.ParseAdd("YichiSishi/"+Current);
        r.Headers.Accept.ParseAdd(accept);
        return r;
    }
    public async Task<ReleasePackage> LatestAsync(CancellationToken token)
    {
        using var timeout=CancellationTokenSource.CreateLinkedTokenSource(token);
        timeout.CancelAfter(TimeSpan.FromSeconds(20));
        using var request=Request(new Uri(Latest),"application/vnd.github+json");
        using var response=await client.SendAsync(request,timeout.Token).ConfigureAwait(false);
        if(response.StatusCode is HttpStatusCode.Forbidden or HttpStatusCode.TooManyRequests)
            return await FromPageAsync(timeout.Token).ConfigureAwait(false);
        if(response.StatusCode==HttpStatusCode.NotFound)throw new UpdateError("GitHub 上暂时没有可用的正式版。");
        response.EnsureSuccessStatusCode();
        using var json=JsonDocument.Parse(await response.Content.ReadAsByteArrayAsync(timeout.Token).ConfigureAwait(false));
        return Parse(json.RootElement);
    }
    static Version StableTag(string? tag)
    {
        if(tag is not ['v',..]||!Version.TryParse(tag[1..],out var version)||version.Build<0||
           version.Revision>=0||tag!="v"+version)
            throw new UpdateError("版本号不符合正式发布格式。");
        return version;
    }
    static string Filename(Version version)=>$"YichiSishi-v{version}-win-x64.exe";
    static Uri AssetUrl(Version version)=>new($"{Project}/releases/download/v{version}/{Filename(version)}");
    static ReleasePackage Package(Version version,long size,string? digest)
    {
        if(size is <=0 or >MaxBytes||digest is not {Length:71}||!digest.StartsWith("sha256:",StringComparison.Ordinal)||
           !digest[7..].All(Uri.IsHexDigit))throw new UpdateError("发布文件缺少有效的大小或 SHA-256 校验信息。");
        return new(version,AssetUrl(version),size,digest[7..].ToUpperInvariant());
    }
    internal static ReleasePackage Parse(JsonElement release)
    {
        string? tag=release.GetProperty("tag_name").GetString();
        var version=StableTag(tag);
        if(release.GetProperty("draft").GetBoolean()||release.GetProperty("prerelease").GetBoolean()||
            release.GetProperty("html_url").GetString()!=$"{Project}/releases/tag/{tag}")
            throw new UpdateError("版本信息不符合正式发布格式，已停止更新。");
        string name=Filename(version);
        var assets=release.GetProperty("assets").EnumerateArray().Where(a=>a.GetProperty("name").GetString()==name).ToArray();
        if(assets.Length!=1||assets[0].GetProperty("state").GetString()!="uploaded"||
            assets[0].GetProperty("browser_download_url").GetString()!=AssetUrl(version).AbsoluteUri)
            throw new UpdateError($"{tag} 暂无匹配的 Windows x64 安装文件。");
        var asset=assets[0];
        var size=asset.GetProperty("size").GetInt64();
        var digest=asset.TryGetProperty("digest",out var hash)?hash.GetString():null;
        return Package(version,size,digest);
    }
    // The anonymous API quota is shared by users on the same network. When
    // limited, use only GitHub's own release link and generated asset list.
    // Never interpret the author's prose or guess a digest from nearby rows.
    internal async Task<ReleasePackage> FromPageAsync(CancellationToken token)
    {
        const string prefix=Project+"/releases/tag/";
        const string limited="GitHub 暂时限制了请求，无法核实发布信息，请稍后再试。";
        using var latest=Request(new Uri(Project+"/releases/latest"),"text/html");
        using var redirect=await client.SendAsync(latest,token).ConfigureAwait(false);
        if(redirect.StatusCode!=HttpStatusCode.Found||redirect.Headers.Location is not {IsAbsoluteUri:true} page||
           !page.AbsoluteUri.StartsWith(prefix,StringComparison.Ordinal))throw new UpdateError(limited);
        var version=StableTag(page.AbsoluteUri[prefix.Length..]);
        async Task<string> Html(Uri address){
            using var request=Request(address,"text/html");
            using var response=await client.SendAsync(request,token).ConfigureAwait(false);
            if(response.StatusCode!=HttpStatusCode.OK)throw new UpdateError(limited);
            return await response.Content.ReadAsStringAsync(token).ConfigureAwait(false);
        }
        string info=await Html(page).ConfigureAwait(false);
        if(!info.Contains("<meta name=\"octolytics-dimension-repository_id\" content=\"1513869342\""))
            throw new UpdateError(limited);
        string html=await Html(new Uri($"{Project}/releases/expanded_assets/v{version}")).ConfigureAwait(false);
        var url=AssetUrl(version);
        var rows=html.Split("</li>").Where(x=>x.Contains($"<a href=\"{url.AbsolutePath}\"")).ToArray();
        const string field="id=\"clipboard-button-";
        if(rows.Length!=1)throw new UpdateError(limited);
        int i=rows[0].IndexOf(field,StringComparison.Ordinal);
        if(i<0||i!=rows[0].LastIndexOf(field,StringComparison.Ordinal))throw new UpdateError(limited);
        string digest=rows[0][(i+field.Length)..].Split('"',2)[0];
        using var head=await OpenAsync(url,token,true).ConfigureAwait(false);
        return Package(version,head.Content.Headers.ContentLength??0,digest);
    }
    async Task<HttpResponseMessage> OpenAsync(Uri url,CancellationToken token,bool headersOnly=false)
    {
        for(int i=0;i<4;i++){
            using var request=Request(url,"application/octet-stream");
            if(headersOnly)request.Method=HttpMethod.Head;
            var response=await client.SendAsync(request,HttpCompletionOption.ResponseHeadersRead,token).ConfigureAwait(false);
            if(response.StatusCode==HttpStatusCode.OK)return response;
            using(response){
                if((int)response.StatusCode is <300 or >=400)response.EnsureSuccessStatusCode();
                if(response.Headers.Location is not {IsAbsoluteUri:true} next||
                    next.Scheme!=Uri.UriSchemeHttps||!next.IsDefaultPort||next.UserInfo.Length!=0||
                    next.Host is not ("release-assets.githubusercontent.com" or "objects.githubusercontent.com"))
                    throw new UpdateError("下载地址不属于 GitHub 的发布服务，已停止更新。");
                url=next;
            }
        }
        throw new UpdateError("GitHub 下载跳转过多，请稍后重试。");
    }
    public async Task DownloadAsync(ReleasePackage package,Stream destination,IProgress<int> progress,CancellationToken token)
    {
        using var timeout=CancellationTokenSource.CreateLinkedTokenSource(token);
        timeout.CancelAfter(TimeSpan.FromMinutes(8));
        using var response=await OpenAsync(package.Download,timeout.Token).ConfigureAwait(false);
        const string damaged="下载大小不符或内容不完整，已取消更新。";
        if(response.Content.Headers.ContentLength is long length&&length!=package.Size)throw new UpdateError(damaged);
        await using var input=await response.Content.ReadAsStreamAsync(timeout.Token).ConfigureAwait(false);
        byte[] buffer=new byte[81920];
        long written=0;
        int previous=-1;
        while(true){
            int n=await input.ReadAsync(buffer,timeout.Token).ConfigureAwait(false);
            if(n==0)break;
            written+=n;
            if(written>package.Size)throw new UpdateError(damaged);
            await destination.WriteAsync(buffer.AsMemory(0,n),timeout.Token).ConfigureAwait(false);
            int percent=(int)(written*100/package.Size);
            if(percent!=previous){progress.Report(percent);previous=percent;}
        }
        if(written!=package.Size)throw new UpdateError(damaged);
        await destination.FlushAsync(timeout.Token).ConfigureAwait(false);
    }
    internal static async Task VerifyBytesAsync(ReleasePackage package,FileStream file,CancellationToken token)
    {
        var hash=Convert.ToHexString(await SHA256.HashDataAsync(file,token).ConfigureAwait(false));
        if(file.Length!=package.Size||!hash.Equals(package.Sha256,StringComparison.OrdinalIgnoreCase))
            throw new UpdateError("SHA-256 校验失败，已取消更新。");
    }
    internal static async Task VerifyAsync(ReleasePackage package,string path,CancellationToken token)
    {
        await using var file=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read,81920,true);
        await VerifyBytesAsync(package,file,token).ConfigureAwait(false);
        var info=FileVersionInfo.GetVersionInfo(path);
        if(info.ProductName!="一池四时"||info.OriginalFilename!="Lotus.dll"||info.ProductVersion?.Split('+')[0]!=package.Version.ToString())
            throw new UpdateError("下载文件的产品或版本与发布信息不符，已取消更新。");
    }
}
