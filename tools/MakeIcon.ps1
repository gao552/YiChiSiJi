$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
function New-LotusIconFrame([int]$size){
    $bmp=[Drawing.Bitmap]::new($size,$size)
    $g=[Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode='AntiAlias'
    $g.ScaleTransform($size/256.0,$size/256.0)
    $water=[Drawing.Drawing2D.LinearGradientBrush]::new([Drawing.Rectangle]::new(0,0,256,256),[Drawing.Color]::FromArgb(31,156,140),[Drawing.Color]::FromArgb(13,55,65),65.0)
    $paper=[Drawing.SolidBrush]::new([Drawing.Color]::FromArgb(255,246,216))
    $red=[Drawing.SolidBrush]::new([Drawing.Color]::FromArgb(241,83,46))
    $fins=[Drawing.SolidBrush]::new([Drawing.Color]::FromArgb(185,226,209))
    $g.FillEllipse($paper,3,3,250,250)
    $g.FillEllipse($water,10,10,236,236)
    $path=[Drawing.Drawing2D.GraphicsPath]::new()
    $path.AddBezier(162,152,179,180,217,180,227,167)
    $path.AddBezier(227,167,210,163,194,156,190,142)
    $path.AddBezier(190,142,190,123,217,102,209,84)
    $path.AddBezier(209,84,180,96,177,132,160,133)
    $g.FillPath($fins,$path)
    $path.Reset()
    $path.AddBezier(89,102,87,79,116,57,159,57)
    $path.AddBezier(159,57,144,76,135,107,109,116)
    $g.FillPath($fins,$path)
    $path.Reset()
    $path.AddBezier(74,150,82,189,110,209,142,213)
    $path.AddBezier(142,213,129,194,124,161,122,150)
    $g.FillPath($fins,$path)
    $path.Reset()
    $path.AddBezier(31,121,66,66,125,82,155,123)
    $path.AddBezier(155,123,168,138,177,136,190,132)
    $path.AddBezier(190,132,188,145,183,151,164,155)
    $path.AddBezier(164,155,107,174,64,183,31,131)
    $path.CloseFigure()
    $g.FillPath($paper,$path)
    $g.SetClip($path)
    $g.FillEllipse($red,54,63,55,56)
    $g.FillEllipse($red,119,101,38,38)
    $g.FillEllipse($red,99,125,41,44)
    $g.ResetClip()
    $g.FillEllipse([Drawing.Brushes]::Black,49,119,14,14)
    $g.FillEllipse($paper,51,121,5,5)
    $g.FillEllipse($paper,56,66,16,16)
    $g.FillEllipse($paper,86,39,10,10)
    $ms=[IO.MemoryStream]::new()
    $bmp.Save($ms,[Drawing.Imaging.ImageFormat]::Png)
    $data=$ms.ToArray()
    foreach($obj in @($ms,$g,$bmp,$path,$water,$paper,$red,$fins)){$obj.Dispose()}
    return ,$data
}
$sizes=16,20,24,32,40,48,64,128,256
$frames=@{}
$stream=[IO.File]::Create((Join-Path $PSScriptRoot '..\Host\lotus.ico'))
$writer=[IO.BinaryWriter]::new($stream)
try {
    $writer.Write([uint16]0);$writer.Write([uint16]1);$writer.Write([uint16]$sizes.Count)
    $offset=6+16*$sizes.Count
    foreach($n in $sizes){
        $data=New-LotusIconFrame $n
        $frames[$n]=$data
        $writer.Write([byte]($n%256));$writer.Write([byte]($n%256))
        $writer.Write([uint16]0);$writer.Write([uint16]1);$writer.Write([uint16]32)
        $writer.Write([uint32]$data.Length);$writer.Write([uint32]$offset)
        $offset+=$data.Length
    }
    foreach($n in $sizes){$writer.Write([byte[]]$frames[$n])}
}finally{$writer.Dispose();$stream.Dispose()}
