param([switch]$StageOnly)
$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try {
    if (-not (Test-Path -LiteralPath 'Host\lotus.ico')) { & .\tools\MakeIcon.ps1 }
    dotnet publish .\Host\Lotus.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:EnableCompressionInSingleFile=true -p:DebugType=embedded -o .\out\win-x64 -v:q --nologo
    if ($LASTEXITCODE -ne 0) { throw 'Publish failed' }
    if ($StageOnly) {Get-Item -LiteralPath '.\out\win-x64\Lotus.exe' | Select-Object FullName,Length,LastWriteTime;return}
    $title = -join ([char[]](0x4e00,0x6c60,0x56db,0x65f6))
    Copy-Item -LiteralPath '.\out\win-x64\Lotus.exe' -Destination ".\$title.exe" -Force
    Get-Item -LiteralPath ".\$title.exe" | Select-Object FullName,Length,LastWriteTime
} finally {Pop-Location}
