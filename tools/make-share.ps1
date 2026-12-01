param([string]$Dist)
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'
$art = [System.Drawing.Image]::FromFile("$Dist\img\art\hero-clean.jpg")
$out = "$Dist\img\share"; New-Item -ItemType Directory -Force $out | Out-Null

function Round-Path($x, $y, $w, $h, $r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $p.AddArc($x, $y, 2*$r, 2*$r, 180, 90); $p.AddArc($x+$w-2*$r, $y, 2*$r, 2*$r, 270, 90)
  $p.AddArc($x+$w-2*$r, $y+$h-2*$r, 2*$r, 2*$r, 0, 90); $p.AddArc($x, $y+$h-2*$r, 2*$r, 2*$r, 90, 90); $p.CloseFigure(); $p
}

function Make($name, $icon, $title, $sub, $titleSize) {
  $W = 1200; $H = 630
  $bmp = New-Object System.Drawing.Bitmap $W, $H
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'; $g.InterpolationMode = 'HighQualityBicubic'; $g.TextRenderingHint = 'AntiAliasGridFit'; $g.PixelOffsetMode = 'HighQuality'
  # the art, shifted right so the snowman and windows stay in view
  $g.DrawImage($art, 150, 0, [int]($H * $art.Width / $art.Height), $H)
  $g.FillRectangle((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 27, 10, 16))), 0, 0, 150, $H)
  # wine panel on the left, fading into the art
  $fade = New-Object System.Drawing.Drawing2D.LinearGradientBrush (New-Object System.Drawing.Rectangle 0, 0, 820, $H), ([System.Drawing.Color]::FromArgb(250, 27, 10, 16)), ([System.Drawing.Color]::FromArgb(0, 27, 10, 16)), 0.0
  $blend = New-Object System.Drawing.Drawing2D.Blend; $blend.Positions = [single[]](0, 0.6, 1); $blend.Factors = [single[]](0, 0.08, 1); $fade.Blend = $blend
  $g.FillRectangle($fade, 0, 0, 820, $H)
  # gold hairline on top
  $g.FillRectangle((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 232, 189, 114))), 0, 0, $W, 6)

  $x = 72
  # the app icon on a soft card
  $ic = [System.Drawing.Image]::FromFile("$Dist\img\icons\$icon")
  $g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(60, 0, 0, 0))), (Round-Path ($x+4) 92 150 150 34))
  $g.SetClip((Round-Path $x 86 150 150 34)); $g.DrawImage($ic, $x, 86, 150, 150); $g.ResetClip()
  $g.DrawPath((New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(140, 232, 189, 114)), 2), (Round-Path $x 86 150 150 34))
  $ic.Dispose()

  $cream = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 255, 247, 240))
  $gold = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 247, 226, 181))
  $soft = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(235, 236, 214, 200))
  $fmt = New-Object System.Drawing.StringFormat
  $tf = New-Object System.Drawing.Font 'Georgia', $titleSize, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
  $th = $g.MeasureString($title, $tf, 760).Height
  $g.DrawString($title, $tf, $cream, (New-Object System.Drawing.RectangleF $x, 262, 760, $th), $fmt)
  $g.DrawString($sub, (New-Object System.Drawing.Font 'Segoe UI', 30, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)), $soft, (New-Object System.Drawing.RectangleF $x, (262 + $th + 10), 700, 50), $fmt)
  # pill: For Windows Â· get-withy.app
  $pf = New-Object System.Drawing.Font 'Segoe UI Semibold', 22, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
  $label = 'For Windows  ' + [char]0x00B7 + '  get-withy.app'
  $sz = $g.MeasureString($label, $pf)
  $g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(70, 232, 189, 114))), (Round-Path $x 540 ($sz.Width + 36) 46 23))
  $g.DrawString($label, $pf, $gold, ($x + 18), 549)

  $enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
  $ep = New-Object System.Drawing.Imaging.EncoderParameters 1
  $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 84L
  $bmp.Save("$out\$name.jpg", $enc, $ep); $g.Dispose(); $bmp.Dispose()
  "{0}.jpg {1:N0} KB" -f $name, ((Get-Item "$out\$name.jpg").Length / 1KB)
}

Make 'withy' 'christmas-edition.png' 'Withy' 'A little Christmas world on your desktop' 96
Make 'christmas-edition' 'christmas-edition.png' "Withy`nChristmas Edition" 'Snow, Santa and lights on your desktop' 62
Make 'snowbuddy' 'snowbuddy.png' 'SnowBuddy' 'A little snowman buddy for your desktop' 88
Make 'withy-pro' 'withy-pro.png' 'Withy Pro' 'Christmas Edition + SnowBuddy, together' 92
$art.Dispose()

