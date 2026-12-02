<#
.SYNOPSIS
  Corta una imagen de SanMap en tiles 256x256 con la misma rejilla que
  TileCutter.exe y SanMap.js: en el zoom z la imagen se divide en 2^z x 2^z
  tiles, guardados como <prefijo>.<z>.<x>.<y>.<ext> (x = columna, y = fila).

  La imagen cubre el mundo de SA-MP de -3000 a 3000 en X e Y.
  Con -Region se limitan los zooms altos a una zona (por ejemplo, Los Santos),
  para no generar miles de tiles que no se van a ver.

  Equivale a TileCutter.exe (aplicación de ventana, no se puede automatizar):
  scripts\compare-tiles.ps1 comprueba que el resultado coincide con los tiles
  que trae SanMap.

.EXAMPLE
  # Mapa estilizado completo (zoom 0-2, la resolución nativa de map.png)
  .\scripts\cut-sanmap-tiles.ps1 -Source .cache\sources\SanMap\js_src\tiles\map.png -Prefix map -MaxZoom 2

.EXAMPLE
  # Satélite: todo el mapa hasta el zoom 3 y solo Los Santos en los zooms 4 y 5
  .\scripts\cut-sanmap-tiles.ps1 -Source .cache\sources\SanMap\js_src\tiles\sat.jpg -Prefix sat -Format jpg -MaxZoom 5 -Region "44,-2892,2997,-768" -RegionFromZoom 4
#>
param(
  [Parameter(Mandatory = $true)][string]$Source,
  [string]$Prefix = "map",
  [string]$OutDir = "",
  [int]$MinZoom = 0,
  [int]$MaxZoom = 2,
  [int]$TileSize = 256,
  [ValidateSet("png", "jpg")][string]$Format = "png",
  [int]$JpegQuality = 85,
  # Zona en coordenadas SA-MP "minX,minY,maxX,maxY"; se aplica desde RegionFromZoom
  [string]$Region = "",
  [int]$RegionFromZoom = 99
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
if (-not $OutDir) { $OutDir = Join-Path $Root "assets\map\tiles" }
if (-not [System.IO.Path]::IsPathRooted($Source)) { $Source = Join-Path $Root $Source }
if (-not (Test-Path $Source)) { throw "No se encontró la imagen fuente: $Source (ejecuta antes scripts\fetch-sources.ps1)" }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

Add-Type -AssemblyName System.Drawing
$jpegCodec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" }
$jpegParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
$jpegParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]$JpegQuality)

$box = $null
if ($Region) {
  $v = $Region.Split(",") | ForEach-Object { [double]$_ }
  $box = @{ MinX = $v[0]; MinY = $v[1]; MaxX = $v[2]; MaxY = $v[3] }
}

$base = [System.Drawing.Bitmap]::FromFile($Source)
try {
  $count = 0
  for ($z = $MinZoom; $z -le $MaxZoom; $z++) {
    $grid = [int][Math]::Pow(2, $z)
    $srcW = $base.Width / $grid
    $srcH = $base.Height / $grid

    # Columnas y filas a cortar (todas, o solo las de la zona)
    $x0 = 0; $x1 = $grid - 1; $y0 = 0; $y1 = $grid - 1
    if ($box -and $z -ge $RegionFromZoom) {
      $x0 = [Math]::Max(0, [Math]::Floor(($box.MinX + 3000) / 6000 * $grid))
      $x1 = [Math]::Min($grid - 1, [Math]::Floor(($box.MaxX + 3000) / 6000 * $grid))
      $y0 = [Math]::Max(0, [Math]::Floor((3000 - $box.MaxY) / 6000 * $grid))   # la Y del juego crece hacia el norte
      $y1 = [Math]::Min($grid - 1, [Math]::Floor((3000 - $box.MinY) / 6000 * $grid))
    }

    for ($tx = $x0; $tx -le $x1; $tx++) {
      for ($ty = $y0; $ty -le $y1; $ty++) {
        $tile = New-Object System.Drawing.Bitmap($TileSize, $TileSize)
        $g = [System.Drawing.Graphics]::FromImage($tile)
        try {
          $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
          $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
          $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
          $attrs = New-Object System.Drawing.Imaging.ImageAttributes
          $attrs.SetWrapMode([System.Drawing.Drawing2D.WrapMode]::TileFlipXY)   # sin bordes claros entre tiles
          $dest = New-Object System.Drawing.Rectangle(0, 0, $TileSize, $TileSize)
          $g.DrawImage($base, $dest, [float]($srcW * $tx), [float]($srcH * $ty), [float]$srcW, [float]$srcH, [System.Drawing.GraphicsUnit]::Pixel, $attrs)
        } finally { $g.Dispose() }

        $out = Join-Path $OutDir ("{0}.{1}.{2}.{3}.{4}" -f $Prefix, $z, $tx, $ty, $Format)
        if ($Format -eq "jpg") { $tile.Save($out, $jpegCodec, $jpegParams) }
        else { $tile.Save($out, [System.Drawing.Imaging.ImageFormat]::Png) }
        $tile.Dispose()
        $count++
      }
    }
    Write-Output ("Zoom {0}: columnas {1}-{2}, filas {3}-{4}" -f $z, $x0, $x1, $y0, $y1)
  }

  # Tile vacío para fuera del mapa (lo trae SanMap)
  $outer = Join-Path (Split-Path -Parent $Source) "map.outer.png"
  if (Test-Path $outer) { Copy-Item $outer (Join-Path $OutDir "map.outer.png") -Force }

  Write-Output ("{0} tiles '{1}' generados en {2} (zoom {3}-{4}, {5}x{5} px, {6})" -f $count, $Prefix, $OutDir, $MinZoom, $MaxZoom, $TileSize, $Format)
} finally {
  $base.Dispose()
}
