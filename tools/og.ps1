# Renders the share images for every character:
#   img/og/<id>.jpg       1200x630  simple card (used for OGP)
#   img/og/<id>-full.jpg  1200x900  detailed card with the description text
#   img/og/<id>-story.jpg 1080x1920 portrait card for Instagram Stories (description included)
#   img/og/site.jpg       1200x630  top page card
# Run after: node tools/build-share.mjs
# Keep this file ASCII-only (PowerShell 5.1 misreads BOM-less UTF-8). Japanese text comes from og-data.json.
param([string]$Root = (Split-Path -Parent $PSScriptRoot), [string]$Lang = '', [switch]$StoryOnly)
# -Lang '' = Japanese (docs/img/og). -Lang en|ko|zh-hans|zh-hant reads docs/img/og/<lang>/og-data.json and writes there.
# -StoryOnly renders just the <id>-story.jpg files (quick re-run after changing DrawStory).

Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$ogDir = if ($Lang) { "docs/img/og/$Lang" } else { 'docs/img/og' }
$dataPath = Join-Path $Root "$ogDir/og-data.json"
$json = Get-Content -LiteralPath $dataPath -Raw -Encoding UTF8 | ConvertFrom-Json
$outDir = Join-Path $Root $ogDir
$drawFull = -not ($json.PSObject.Properties.Name -contains 'full') -or [bool]$json.full
$drawStory = ($json.PSObject.Properties.Name -contains 'story') -and [bool]$json.story

$W = 1200
$fontName = if ($json.PSObject.Properties.Name -contains 'font' -and $json.font) { [string]$json.font } else { 'Zen Maru Gothic' }
$fams = (New-Object System.Drawing.Text.InstalledFontCollection).Families | ForEach-Object { $_.Name }
if ($fams -notcontains $fontName) { $fontName = 'Yu Gothic UI' }

$jpegCodec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$encParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
$encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]86)

function Hex($s) { return [System.Drawing.ColorTranslator]::FromHtml($s) }
function RoundRect([single]$x, [single]$y, [single]$w, [single]$h, [single]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $p.AddArc($x, $y, $d, $d, 180, 90)
  $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}
function NewFont([single]$size, [bool]$bold) {
  $style = if ($bold) { [System.Drawing.FontStyle]::Bold } else { [System.Drawing.FontStyle]::Regular }
  return New-Object System.Drawing.Font($fontName, $size, $style, [System.Drawing.GraphicsUnit]::Pixel)
}
function FitFont([System.Drawing.Graphics]$g, [string]$text, [single]$size, [single]$maxW, [single]$minSize, [bool]$bold) {
  while ($size -gt $minSize) {
    $f = NewFont $size $bold
    $m = $g.MeasureString($text, $f)
    if ($m.Width -le $maxW) { return $f }
    $f.Dispose()
    $size -= 2
  }
  return (NewFont $minSize $bold)
}
function NewCanvas([int]$w, [int]$h) {
  $bmp = New-Object System.Drawing.Bitmap($w, $h)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  return @($bmp, $g)
}
function SaveJpeg([System.Drawing.Bitmap]$bmp, [string]$path) {
  if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path -Force }
  $bmp.Save($path, $jpegCodec, $encParams)
}

$ink = Hex '#2a3050'; $ink2 = Hex '#5d6482'; $white = [System.Drawing.Color]::White
$siteLabel = 'https://nishikawa251.github.io/touhou-seikaku-shindan/'
$fmtCenter = New-Object System.Drawing.StringFormat
$fmtCenter.Alignment = [System.Drawing.StringAlignment]::Center
$fmtCenter.LineAlignment = [System.Drawing.StringAlignment]::Center
$fmtLeft = New-Object System.Drawing.StringFormat
$fmtLeft.LineAlignment = [System.Drawing.StringAlignment]::Center
$fmtWrap = New-Object System.Drawing.StringFormat
$fmtWrap.Trimming = [System.Drawing.StringTrimming]::Word
$fmtRight = New-Object System.Drawing.StringFormat
$fmtRight.Alignment = [System.Drawing.StringAlignment]::Far

# Draws the character card. $H = 630 (simple) or 900 (with description).
function DrawCard([System.Drawing.Graphics]$g, $c, [int]$H, [bool]$withDesc) {
  $main = Hex $c.color; $soft = Hex $c.soft
  $g.Clear($soft)
  $g.FillRectangle((New-Object System.Drawing.SolidBrush($main)), 0, 0, $W, 14)

  # portrait panel
  $panel = RoundRect 56 50 440 530 28
  $g.FillPath((New-Object System.Drawing.SolidBrush($white)), $panel)
  $g.DrawPath((New-Object System.Drawing.Pen($main, 4)), $panel)
  $img = [System.Drawing.Image]::FromFile((Join-Path $Root ("tools/art-src/" + $c.id + ".png")))
  $g.DrawImage($img, 76, 65, 400, 500)
  $img.Dispose()

  $x = 540; $right = $W - 56; $maxW = $right - $x
  $f = NewFont 26 $true
  $g.DrawString($json.labels.title, $f, (New-Object System.Drawing.SolidBrush($main)), $x, 54); $f.Dispose()
  $f = NewFont 28 $false
  $g.DrawString($json.labels.pre, $f, (New-Object System.Drawing.SolidBrush($ink2)), $x, 96); $f.Dispose()
  $f = FitFont $g $c.name 72 $maxW 40 $true
  $g.DrawString($c.name, $f, (New-Object System.Drawing.SolidBrush($ink)), $x - 6, 136); $nameH = $g.MeasureString($c.name, $f).Height; $f.Dispose()
  $y = 136 + [Math]::Max($nameH, 90) + 10
  $f = NewFont 30 $true
  $codeW = $g.MeasureString($c.mbti, $f).Width + 36
  $pill = RoundRect $x $y $codeW 50 25
  $g.FillPath((New-Object System.Drawing.SolidBrush($main)), $pill)
  $g.DrawString($c.mbti, $f, (New-Object System.Drawing.SolidBrush($white)), (New-Object System.Drawing.RectangleF($x, $y, $codeW, 50)), $fmtCenter)
  $g.DrawString($c.typeName, $f, (New-Object System.Drawing.SolidBrush($main)), (New-Object System.Drawing.RectangleF(($x + $codeW + 14), $y, ($maxW - $codeW - 14), 50)), $fmtLeft)
  $f.Dispose()
  $y += 70
  $f = FitFont $g $c.catch 38 $maxW 26 $true
  $g.DrawString($c.catch, $f, (New-Object System.Drawing.SolidBrush($main)), $x - 3, $y); $y += $g.MeasureString($c.catch, $f).Height + 14; $f.Dispose()
  $f = NewFont 24 $true
  $tx = $x; $ty = $y
  foreach ($t in $c.traits) {
    $tw = $g.MeasureString($t, $f).Width + 30
    if (($tx + $tw) -gt $right) { $tx = $x; $ty += 52 }
    $tag = RoundRect $tx $ty $tw 42 21
    $g.FillPath((New-Object System.Drawing.SolidBrush($white)), $tag)
    $g.DrawPath((New-Object System.Drawing.Pen($main, 2)), $tag)
    $g.DrawString($t, $f, (New-Object System.Drawing.SolidBrush($main)), (New-Object System.Drawing.RectangleF($tx, $ty, $tw, 42)), $fmtCenter)
    $tx += $tw + 10
  }
  $f.Dispose()

  if ($withDesc) {
    # description box under the portrait, full width
    $box = RoundRect 56 612 ($W - 112) 230 22
    $g.FillPath((New-Object System.Drawing.SolidBrush($white)), $box)
    $g.DrawPath((New-Object System.Drawing.Pen($main, 2)), $box)
    $f = NewFont 25 $false
    $g.DrawString($c.desc, $f, (New-Object System.Drawing.SolidBrush($ink)), (New-Object System.Drawing.RectangleF(80, 628, ($W - 160), 150)), $fmtWrap); $f.Dispose()
    $f = NewFont 21 $false
    $blurb = $c.mbti + ' ' + $c.typeName + ': ' + $c.typeBlurb
    $g.DrawString($blurb, $f, (New-Object System.Drawing.SolidBrush($ink2)), (New-Object System.Drawing.RectangleF(80, 790, ($W - 160), 44)), $fmtWrap); $f.Dispose()
  }

  $f = NewFont 22 $false
  $g.DrawString($siteLabel, $f, (New-Object System.Drawing.SolidBrush($ink2)), (New-Object System.Drawing.RectangleF(0, ($H - 44), $W, 30)), $fmtCenter); $f.Dispose()
  $f = NewFont 20 $false
  $g.DrawString($json.labels.credit, $f, (New-Object System.Drawing.SolidBrush($ink2)), 56, ($H - 38)); $f.Dispose()
}

# Draws the portrait (1080x1920) card for Instagram Stories: the same parts as the detailed card, stacked.
# The top and bottom 250px are left empty because Instagram's own UI covers them.
function DrawStory([System.Drawing.Graphics]$g, $c) {
  $SW = 1080
  $main = Hex $c.color; $soft = Hex $c.soft
  $g.Clear($soft)
  $g.FillRectangle((New-Object System.Drawing.SolidBrush($main)), 0, 0, $SW, 22)
  $x = 80; $right = $SW - 80; $maxW = $right - $x

  $f = NewFont 40 $true
  $g.DrawString($json.labels.title, $f, (New-Object System.Drawing.SolidBrush($main)), $x, 262); $f.Dispose()
  $f = NewFont 40 $false
  $g.DrawString($json.labels.pre, $f, (New-Object System.Drawing.SolidBrush($ink2)), $x, 318); $f.Dispose()

  # portrait panel, full width, portrait centered
  $panel = RoundRect $x 390 $maxW 500 48
  $g.FillPath((New-Object System.Drawing.SolidBrush($white)), $panel)
  $g.DrawPath((New-Object System.Drawing.Pen($main, 6)), $panel)
  $img = [System.Drawing.Image]::FromFile((Join-Path $Root ("tools/art-src/" + $c.id + ".png")))
  $g.DrawImage($img, ($SW / 2 - 192), 400, 384, 480)
  $img.Dispose()

  # name (GDI+ measures tall line boxes, so the next row is placed a fixed distance below)
  $f = FitFont $g $c.name 112 $maxW 56 $true
  $g.DrawString($c.name, $f, (New-Object System.Drawing.SolidBrush($ink)), $x - 8, 892); $f.Dispose()
  $y = 1058
  $f = NewFont 44 $true
  $codeW = $g.MeasureString($c.mbti, $f).Width + 56
  $pill = RoundRect $x $y $codeW 68 34
  $g.FillPath((New-Object System.Drawing.SolidBrush($main)), $pill)
  $g.DrawString($c.mbti, $f, (New-Object System.Drawing.SolidBrush($white)), (New-Object System.Drawing.RectangleF($x, $y, $codeW, 68)), $fmtCenter)
  $g.DrawString($c.typeName, $f, (New-Object System.Drawing.SolidBrush($main)), (New-Object System.Drawing.RectangleF(($x + $codeW + 20), $y, ($maxW - $codeW - 20), 68)), $fmtLeft)
  $f.Dispose()
  $y = 1140
  $f = FitFont $g $c.catch 54 $maxW 34 $true
  $g.DrawString($c.catch, $f, (New-Object System.Drawing.SolidBrush($main)), $x - 4, $y); $f.Dispose()
  $y = 1228
  # trait tags: shrink the font until the 4 tags fit on one row (English tags are long); if they still wrap, the box below shrinks
  $size = 30
  while ($size -gt 20) {
    $f = NewFont $size $true
    $tot = 0; foreach ($t in $c.traits) { $tot += $g.MeasureString($t, $f).Width + 40 + 14 }
    if ($tot - 14 -le $maxW) { break }
    $f.Dispose(); $size -= 2
  }
  $tx = $x; $ty = $y
  foreach ($t in $c.traits) {
    $tw = $g.MeasureString($t, $f).Width + 40
    if (($tx + $tw) -gt $right) { $tx = $x; $ty += 68 }
    $tag = RoundRect $tx $ty $tw 56 28
    $g.FillPath((New-Object System.Drawing.SolidBrush($white)), $tag)
    $g.DrawPath((New-Object System.Drawing.Pen($main, 3)), $tag)
    $g.DrawString($t, $f, (New-Object System.Drawing.SolidBrush($main)), (New-Object System.Drawing.RectangleF($tx, $ty, $tw, 56)), $fmtCenter)
    $tx += $tw + 14
  }
  $f.Dispose()
  $y = $ty + 56 + 24

  # description box: from under the tags down to the footer. The text shrinks until it fits.
  $boxH = 1610 - $y
  $box = RoundRect $x $y $maxW $boxH 28
  $g.FillPath((New-Object System.Drawing.SolidBrush($white)), $box)
  $g.DrawPath((New-Object System.Drawing.Pen($main, 3)), $box)
  $tw = $maxW - 52; $th = $boxH - 104
  $size = 27
  while ($size -gt 16) {
    $f = NewFont $size $false
    if ($g.MeasureString($c.desc, $f, [int]$tw, $fmtWrap).Height -le $th) { break }
    $f.Dispose(); $size -= 1
  }
  $g.DrawString($c.desc, $f, (New-Object System.Drawing.SolidBrush($ink)), (New-Object System.Drawing.RectangleF(($x + 26), ($y + 18), $tw, $th)), $fmtWrap); $f.Dispose()
  $f = NewFont 22 $false
  $blurb = $c.mbti + ' ' + $c.typeName + ': ' + $c.typeBlurb
  $g.DrawString($blurb, $f, (New-Object System.Drawing.SolidBrush($ink2)), (New-Object System.Drawing.RectangleF(($x + 26), ($y + $boxH - 80), $tw, 66)), $fmtWrap); $f.Dispose()

  $f = NewFont 30 $false
  $g.DrawString($siteLabel, $f, (New-Object System.Drawing.SolidBrush($ink2)), (New-Object System.Drawing.RectangleF(0, 1624, $SW, 36)), $fmtCenter); $f.Dispose()
  $f = NewFont 26 $false
  $g.DrawString($json.labels.credit, $f, (New-Object System.Drawing.SolidBrush($ink2)), (New-Object System.Drawing.RectangleF($x, 1662, 500, 32)), $fmtLeft)
  $g.DrawString($json.labels.credit2, $f, (New-Object System.Drawing.SolidBrush($ink2)), (New-Object System.Drawing.RectangleF(($right - 500), 1662, 500, 32)), $fmtRight); $f.Dispose()
}

# "Dopagaki mode" stamp, same look as drawStamp() in app.js (red box, dashed gold inner line, tilted -4 deg)
# $sx/$sy = the stamp's right-top corner (defaults suit the 1200x630 card; the story card passes its own)
function DrawStamp([System.Drawing.Graphics]$g, [single]$sx = -1, [single]$sy = 476) {
  $boxW = 420; $boxH = 81
  if ($sx -lt 0) { $sx = $W - 56 }
  $g.TranslateTransform($sx, $sy)
  $g.RotateTransform(-4)
  $g.FillPath((New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(60, 0, 0, 0))), (RoundRect (-$boxW) 3 $boxW $boxH 14))
  $g.FillPath((New-Object System.Drawing.SolidBrush((Hex '#c1121f'))), (RoundRect (-$boxW) 0 $boxW $boxH 14))
  $pen = New-Object System.Drawing.Pen((Hex '#ffe08a'), 3)
  $pen.DashPattern = [single[]]@(3.3, 2.3)
  $g.DrawPath($pen, (RoundRect (-$boxW + 7) 7 ($boxW - 14) ($boxH - 14) 9)); $pen.Dispose()
  $f = NewFont 30 $true
  $g.DrawString($json.labels.stampTitle, $f, (New-Object System.Drawing.SolidBrush($white)), (New-Object System.Drawing.RectangleF(-$boxW, 11, $boxW, 36)), $fmtCenter); $f.Dispose()
  $f = NewFont 17 $true
  $g.DrawString($json.labels.stampSub, $f, (New-Object System.Drawing.SolidBrush($white)), (New-Object System.Drawing.RectangleF(-$boxW, 47, $boxW, 24)), $fmtCenter); $f.Dispose()
  $g.ResetTransform()
}

$n = 0
foreach ($c in $json.chars) {
  if (-not $StoryOnly) {
  $pair = NewCanvas $W 630; $bmp = $pair[0]; $g = $pair[1]
  DrawCard $g $c 630 $false
  SaveJpeg $bmp (Join-Path $outDir ($c.id + '.jpg'))
  $g.Dispose(); $bmp.Dispose()

  # dopagaki-mode card: the simple card plus the stamp (used as the OGP image of s/<id>-q.html)
  $pair = NewCanvas $W 630; $bmp = $pair[0]; $g = $pair[1]
  DrawCard $g $c 630 $false
  DrawStamp $g
  SaveJpeg $bmp (Join-Path $outDir ($c.id + '-q.jpg'))
  $g.Dispose(); $bmp.Dispose()
  }

  if ($drawFull -and -not $StoryOnly) {
    $pair = NewCanvas $W 900; $bmp = $pair[0]; $g = $pair[1]
    DrawCard $g $c 900 $true
    SaveJpeg $bmp (Join-Path $outDir ($c.id + '-full.jpg'))
    $g.Dispose(); $bmp.Dispose()
  }
  if ($drawStory) {
    # portrait card for Instagram Stories (the dopagaki stamp is drawn in the browser, see drawStamp() in app.js)
    $pair = NewCanvas 1080 1920; $bmp = $pair[0]; $g = $pair[1]
    DrawStory $g $c
    SaveJpeg $bmp (Join-Path $outDir ($c.id + '-story.jpg'))
    $g.Dispose(); $bmp.Dispose()
  }
  $n++
}
if ($StoryOnly) { Write-Output ("rendered " + $n + " story cards into " + $outDir); exit 0 }

# site image: spell-card style frame, big title, tilted portrait row
$pair = NewCanvas $W 630; $bmp = $pair[0]; $g = $pair[1]
$accent = Hex '#cf2f6b'; $line = Hex '#e4d9c6'; $paper = Hex '#f3ebe0'
$g.Clear($paper)
# faint dot pattern on the paper
$dot = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(22, 42, 48, 80))
for ($yy = 14; $yy -lt 630; $yy += 28) { for ($xx = 14; $xx -lt $W; $xx += 28) { $g.FillEllipse($dot, $xx, $yy, 3, 3) } }
# card with shadow and a left accent band
$shadow = RoundRect 36 44 1128 558 28
$g.FillPath((New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(40, 42, 48, 80))), $shadow)
$card = RoundRect 36 36 1128 558 28
$g.FillPath((New-Object System.Drawing.SolidBrush($white)), $card)
$g.SetClip($card)
$g.FillRectangle((New-Object System.Drawing.SolidBrush($accent)), 36, 36, 18, 558)
# outlined watermark in the top-right corner
$wm = New-Object System.Drawing.Drawing2D.GraphicsPath
$wm.AddString('137', (New-Object System.Drawing.FontFamily($fontName)), [int][System.Drawing.FontStyle]::Bold, 190, (New-Object System.Drawing.PointF(790, 56)), $fmtLeft)
$g.DrawPath((New-Object System.Drawing.Pen((Hex '#f4d6e2'), 3)), $wm)
$g.ResetClip()
$g.DrawPath((New-Object System.Drawing.Pen($line, 2)), $card)
# eyebrow: pill badge + meta
$f = NewFont 22 $true
$m = $g.MeasureString($json.labels.siteEyebrow, $f)
$pill = RoundRect 92 70 ($m.Width + 36) 40 20
$g.FillPath((New-Object System.Drawing.SolidBrush($accent)), $pill)
$g.DrawString($json.labels.siteEyebrow, $f, (New-Object System.Drawing.SolidBrush($white)), (New-Object System.Drawing.RectangleF(92, 70, ($m.Width + 36), 40)), $fmtCenter); $f.Dispose()
$f = NewFont 24 $false
$g.DrawString($json.labels.siteMeta, $f, (New-Object System.Drawing.SolidBrush($ink2)), (New-Object System.Drawing.RectangleF((92 + $m.Width + 52), 70, 600, 40)), $fmtLeft); $f.Dispose()
# title and subtitle
$f = FitFont $g $json.labels.siteTitle 92 1000 54 $true
$g.DrawString($json.labels.siteTitle, $f, (New-Object System.Drawing.SolidBrush($ink)), (New-Object System.Drawing.RectangleF(84, 112, 1000, 120)), $fmtLeft); $f.Dispose()
$f = NewFont 34 $true
$g.DrawString($json.labels.siteSub, $f, (New-Object System.Drawing.SolidBrush($accent)), (New-Object System.Drawing.RectangleF(92, 232, 1000, 50)), $fmtLeft); $f.Dispose()
# tilted portrait row
$ids = @('reimu', 'marisa', 'sakuya', 'youmu', 'sanae', 'koishi', 'nue', 'flandre')
$tilts = @(-6, 4, -3, 5, -5, 3, -4, 6)
$pw = 124; $ph = 156; $step = 130
$startX = [int](($W - (($ids.Count - 1) * $step + $pw)) / 2) + 8
for ($i = 0; $i -lt $ids.Count; $i++) {
  $cx = $startX + $i * $step + $pw / 2
  $cy = 380 + (($i % 2) * 14)
  $g.TranslateTransform($cx, $cy)
  $g.RotateTransform($tilts[$i])
  $cardP = RoundRect (-$pw / 2) (-$ph / 2) $pw $ph 16
  $g.FillPath((New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(36, 42, 48, 80))), (RoundRect (-$pw / 2) (-$ph / 2 + 5) $pw $ph 16))
  $g.FillPath((New-Object System.Drawing.SolidBrush($white)), $cardP)
  $g.DrawPath((New-Object System.Drawing.Pen($line, 2)), $cardP)
  $img = [System.Drawing.Image]::FromFile((Join-Path $Root ('tools/art-src/' + $ids[$i] + '.png')))
  $g.DrawImage($img, (-$pw / 2 + 4), (-$ph / 2 + 4), ($pw - 8), ($ph - 8))
  $img.Dispose()
  $g.ResetTransform()
}
# footer: url left, credits right
$f = NewFont 22 $false
$g.DrawString($siteLabel, $f, (New-Object System.Drawing.SolidBrush($ink2)), (New-Object System.Drawing.RectangleF(92, 534, 700, 30)), $fmtLeft); $f.Dispose()
$f = NewFont 20 $false
$g.DrawString($json.labels.credit, $f, (New-Object System.Drawing.SolidBrush($ink2)), (New-Object System.Drawing.RectangleF(600, 520, 508, 28)), $fmtRight)
$g.DrawString($json.labels.credit2, $f, (New-Object System.Drawing.SolidBrush($ink2)), (New-Object System.Drawing.RectangleF(600, 548, 508, 28)), $fmtRight); $f.Dispose()
SaveJpeg $bmp (Join-Path $outDir 'site.jpg')
$g.Dispose(); $bmp.Dispose()

Write-Output ("rendered " + $n + " characters (simple + dopagaki" + $(if ($drawFull) { " + full" } else { "" }) + ") and site.jpg into " + $outDir)
