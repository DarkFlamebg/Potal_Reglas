<#
.SYNOPSIS
  Compara los tiles generados con cut-sanmap-tiles.ps1 con los que trae
  SanMap (cortados con TileCutter.exe). Si la rejilla y el nombre coinciden,
  la diferencia media por canal es pequeña (solo cambia el remuestreo).

.EXAMPLE
  .\scripts\compare-tiles.ps1 -Generated assets\map\tiles -Reference .cache\sources\SanMap\js_src\tiles -Prefix map -Zoom 2
#>
param(
  [Parameter(Mandatory = $true)][string]$Generated,
  [Parameter(Mandatory = $true)][string]$Reference,
  [string]$Prefix = "map",
  [int]$Zoom = 2,
  [double]$MaxMeanDiff = 8   # de 0 a 255
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
if (-not [System.IO.Path]::IsPathRooted($Generated)) { $Generated = Join-Path $Root $Generated }
if (-not [System.IO.Path]::IsPathRooted($Reference)) { $Reference = Join-Path $Root $Reference }
Add-Type -AssemblyName System.Drawing

function Read-Rgb([string]$path) {
  $src = [System.Drawing.Bitmap]::FromFile($path)
  $bmp = New-Object System.Drawing.Bitmap($src.Width, $src.Height, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp); $g.DrawImage($src, 0, 0, $src.Width, $src.Height); $g.Dispose(); $src.Dispose()
  $rect = New-Object System.Drawing.Rectangle(0, 0, $bmp.Width, $bmp.Height)
  $data = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, $bmp.PixelFormat)
  $bytes = New-Object byte[] ($data.Stride * $bmp.Height)
  [System.Runtime.InteropServices.Marshal]::Copy($data.Scan0, $bytes, 0, $bytes.Length)
  $bmp.UnlockBits($data); $bmp.Dispose()
  return $bytes
}

$grid = [int][Math]::Pow(2, $Zoom)
$worst = 0.0
$fail = 0
for ($x = 0; $x -lt $grid; $x++) {
  for ($y = 0; $y -lt $grid; $y++) {
    $name = "$Prefix.$Zoom.$x.$y.png"
    $a = Read-Rgb (Join-Path $Generated $name)
    $b = Read-Rgb (Join-Path $Reference $name)
    if ($a.Length -ne $b.Length) { throw "Tamaño distinto en $name" }
    [long]$sum = 0
    for ($i = 0; $i -lt $a.Length; $i++) { $sum += [Math]::Abs([int]$a[$i] - [int]$b[$i]) }
    $mean = $sum / $a.Length
    if ($mean -gt $worst) { $worst = $mean }
    $ok = $mean -le $MaxMeanDiff
    if (-not $ok) { $fail++ }
    Write-Output ("{0,-16} diferencia media {1,6:N2}  {2}" -f $name, $mean, ($(if ($ok) { "OK" } else { "DISTINTO" })))
  }
}
Write-Output ("Peor tile: {0:N2} de 255. {1} de {2} tiles por encima de {3}." -f $worst, $fail, ($grid * $grid), $MaxMeanDiff)
if ($fail) { exit 1 }
