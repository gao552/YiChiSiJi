# Sample the ink and the snow in stills produced by the offscreen test host.
# Pixel tests are independent of the simulation's own "pack" counter.
param([switch]$Render,[string]$Folder=(Join-Path $PSScriptRoot '..\Proof'),[string]$Executable)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$moments='0','1.5','5','8','12','16','21','30'
if($Render){
    if(-not (Test-Path -LiteralPath $Folder)){New-Item -ItemType Directory -Path $Folder | Out-Null}
    $root=(Get-Item -LiteralPath $Folder).FullName
    $name=-join([char[]](0x4e00,0x6c60,0x56db,0x65f6))
    if(!$Executable){$Executable=Join-Path $PSScriptRoot "..\$name.exe"}
    $exe=(Resolve-Path -LiteralPath $Executable).Path
    foreach($moment in $moments){
        $dest=Join-Path $root "ink-powder$moment.png"
        $process=Start-Process -FilePath $exe -ArgumentList '--render',('"' + $dest + '"'),'1536','864',"season=0&to=3&t=$moment" -WindowStyle Hidden -PassThru -Wait
        if($process.ExitCode -ne 0){throw "Render failed at $moment seconds"}
    }
}
# Restrict comparisons to dark exposed areas that eventually hold bright snow.
# The same snow changes brightness as clouds pass overhead, so measure the
# arrival of cool, light surfaces rather than count only fully sunlit whites.
$spring=[Drawing.Bitmap]::new([string](Resolve-Path -LiteralPath (Join-Path $Folder 'ink-powder0.png')))
$winter=[Drawing.Bitmap]::new([string](Resolve-Path -LiteralPath (Join-Path $Folder 'ink-powder30.png')))
function Measure-SnowCoverage($image, $x1, $y1, $x2, $y2){
    # Convert from the new 1672 x 941 painting to this 16:9 fixture with
    # water at 50%. Match the inverse crop and lens in Pond.framing().
    $aspect=$image.Width*539/($image.Height*.50*1672)
    $crop=[math]::Min(.09,[math]::Max(-.13,1.0-1.0/$aspect))
    $bend=[math]::Min(.80,[math]::Max(0.0,($aspect*(1.0-$crop)-1.0)*1.52))
    $left,$right=foreach($artX in $x1,$x2){
        $u=$artX/1672.0
        [int]($image.Width*2*$u/(1+$bend+[math]::Sqrt((1+$bend)*(1+$bend)-4*$bend*$u)))
    }
    $top=[int]($image.Height*.50*($y1/539.0-$crop)/(1-$crop))
    $bottom=[int]($image.Height*.50*($y2/539.0-$crop)/(1-$crop))
    $white=0; $all=0
    for($y=$top;$y -lt $bottom;$y++){
        for($x=$left;$x -lt $right;$x++){
            $end=$winter.GetPixel($x,$y)
            if($end.B -lt 221 -or $end.G -lt 185 -or $end.R -lt 165 -or $end.R -gt $end.B+2){continue}
            $before=$spring.GetPixel($x,$y)
            if($before.G -ge 163 -or $before.B -ge 163){continue}
            $c=$image.GetPixel($x,$y)
            if($c.B -ge 177 -and $c.G -ge 152 -and $c.R -ge 126 -and $c.B -ge $c.R+4){$white++}
            $all++
        }
    }
    if($all -lt 100){throw "Too few exposed points for snow check at $x1,$y1"}
    [Math]::Round(100*$white/$all,2)
}
$samples=foreach($moment in $moments){
    $path=Join-Path $Folder "ink-powder$moment.png"
    $result=Get-Content -Encoding utf8 -LiteralPath "$path.log" -Raw |ConvertFrom-Json
    if ($result.gl -ne 0 -or $result.fish -ne 2 -or $result.season -ne 3){throw 'Rendering or fixture failed'}
    $im=[Drawing.Bitmap]::new([string](Resolve-Path -LiteralPath $path))
    try {
        [pscustomobject]@{
            Time=[double]::Parse($moment,[cultureinfo]::InvariantCulture)
            Flakes=$result.flakes
            Deposits=$result.landed
            Roof=(Measure-SnowCoverage $im 255 312 415 368)
            Pine=(Measure-SnowCoverage $im 176 115 403 194)
            Rocks=(Measure-SnowCoverage $im 9 348 243 443)
        }
    } finally {$im.Dispose()}
}
$spring.Dispose();$winter.Dispose()
$samples|Format-Table -AutoSize
if($samples[0].Flakes -ne 0 -or $samples[1].Flakes -lt 1 -or $samples[1].Deposits -gt 3) {throw 'Airborne snow should precede deposits'}
foreach($zone in 'Roof','Pine','Rocks'){
    if ([math]::Abs($samples[0].$zone-$samples[1].$zone) -gt 3) {throw "Premature snow at $zone"}
    $baseline=$samples[0].$zone
    if ($samples[-1].$zone -lt 84){throw "Insufficient coverage at $zone"}
    for($i=1;$i -lt $samples.Count;$i++){
        if($samples[$i].$zone -lt $samples[$i-1].$zone-3){throw "Unnatural loss of snow at $zone"}
    }
    if (-not ($samples | Where-Object { $_.$zone -gt $baseline+2 -and $_.$zone -lt $samples[-1].$zone-2 })){throw "Missing partial coverage at $zone"}
}
'PASS  Falling snow, then partial, then full accumulation in all three separate regions.'
