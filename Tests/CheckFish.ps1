# Offline WebView2 exercises. Test fixtures stay out of the published package.
$ErrorActionPreference='Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
    $root=(New-Item -Path 'Proof\FishChecks' -ItemType Directory -Force).FullName
    dotnet build 'Host\Lotus.csproj' -c Release --nologo -v:q -p:FishChecks=true -o 'out\FishChecks'
    if($LASTEXITCODE -ne 0){throw 'Check build failed'}
    $exe=(Resolve-Path 'out\FishChecks\Lotus.exe').Path
    foreach($case in @(
        @('greet',1920,1080),
        @('release',1366,768),
        @('release',600,960),
        @('appetite',1920,1080),
        @('appetite',1366,768),
        @('appetite',600,960),
        @('updates',1366,768),
        @('updates',600,960),
        @('journey',1920,1080),
        @('journey',1366,768),
        @('journey',600,960),
        @('journey',3840,2160),
        @('veil',1536,864),
        @('atlas',2208,1458)
    )){
        $name,$width,$height=$case
        $dest=Join-Path $root "$name-$width.png"
        $run=Start-Process -FilePath $exe -ArgumentList '--render',('"' + $dest + '"'),$width,$height,"test=$name&season=0" -WindowStyle Hidden -Wait -PassThru
        $log=Get-Content -LiteralPath "$dest.log" -Encoding UTF8 -Raw
        if($run.ExitCode -ne 0){throw $log}
        $metrics=$log|ConvertFrom-Json
        if($metrics.gl -ne 0 -or !$metrics.checks -or ($name -eq 'journey' -and $metrics.checks.Count -lt 65)){throw $log}
        Write-Output "PASS  $name ${width}x$height  $($metrics.checks.Count) checks"
    }
} finally {Pop-Location}
