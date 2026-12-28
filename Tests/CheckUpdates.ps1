param([switch]$VerifyGitHub)
$ErrorActionPreference='Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
    $base=(New-Item -ItemType Directory -Path 'out\UpdateChecks' -Force).FullName
    $run=(New-Item -ItemType Directory -Path (Join-Path $base ('QA '+[guid]::NewGuid().ToString('N')))).FullName
    foreach($version in '0.0.1','0.0.2'){
        $output=Join-Path $base $version
        dotnet publish Host\Lotus.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:EnableCompressionInSingleFile=true -p:UpdateChecks=true "-p:Version=$version" -o $output --nologo -v:q
        if($LASTEXITCODE -ne 0){throw 'Update fixture build failed'}
    }
    $exe=Join-Path $run '测试程序.exe'
    $next=Join-Path $base '0.0.2\Lotus.exe'
    $log=Join-Path $run 'update.log'
    Copy-Item -LiteralPath (Join-Path $base '0.0.1\Lotus.exe') -Destination $exe
    New-Item -ItemType File -Path (Join-Path $run 'fixture.only') | Out-Null
    $child=Start-Process -FilePath $exe -ArgumentList '--local',('"'+$next+'"') -WindowStyle Hidden -PassThru
    if(!$child.WaitForExit(100000)){throw 'Update test timed out'}
    if($child.ExitCode -ne 0){throw (Get-Content -LiteralPath $log -Raw -Encoding utf8)}
    $marker=Join-Path $run 'resumed.ok'
    for($n=0;$n -lt 100 -and !(Test-Path -LiteralPath $marker);$n++){Start-Sleep -Milliseconds 100}
    if(!(Test-Path -LiteralPath $marker)){throw 'Updated test program did not resume'}
    if($VerifyGitHub){
        $check=Start-Process -FilePath $exe -ArgumentList '--verify-live' -WindowStyle Hidden -Wait -PassThru
        if($check.ExitCode -ne 0){throw (Get-Content -LiteralPath $log -Raw -Encoding utf8)}
    }
    Get-Content -LiteralPath $log -Encoding utf8
    foreach($file in @($exe,"$exe.previous")){
        if((Split-Path -Parent $file) -eq $run){Remove-Item -LiteralPath $file}
    }
} finally {Pop-Location}
