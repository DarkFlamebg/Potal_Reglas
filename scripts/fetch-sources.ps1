<#
.SYNOPSIS
  Descarga las fuentes del prototipo del mapa en versiones fijas y comprueba
  que son exactamente las usadas (SHA-256).

  - SanMap (RenanMsV/SanMap, Unlicense): proyección, TileCutter.exe y las
    imágenes fuente map.png (1536 px) y sat.jpg (6000 px).
  - OpenSanAndreasMap (OpenGameMaps/gtasagit, CC-BY-SA 3.0): sanandreas.osm.
  - Fotos de referencia de skins de open.mp (assets.open.mp).

  Todo va a .cache/sources (no se sube al repositorio), salvo las fotos de
  skins, que van a assets/skins.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\fetch-sources.ps1
#>
param(
  [int[]]$Skins = @(0, 1, 271)
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
$Cache = Join-Path $Root ".cache\sources"
New-Item -ItemType Directory -Force -Path $Cache | Out-Null

$Repos = @(
  @{ Name = "SanMap";   Url = "https://github.com/RenanMsV/SanMap.git";      Commit = "fc75ad114656b130a0e470c617920489960d7df2" },
  @{ Name = "gtasagit"; Url = "https://github.com/OpenGameMaps/gtasagit.git"; Commit = "8efec0cce8b4561938ea1c902aa89d17fc6e0c2c" }
)

# Huellas de los archivos que usan los scripts (para saber que la fuente no ha cambiado)
$Expected = @{
  "SanMap\js_src\tiles\sat.jpg"  = "efb8607142e0f4a4"
  "SanMap\js_src\tiles\map.png"  = "0a254cdbabb18f6e"
  "gtasagit\sanandreas.osm"      = "2fb7e86f495b8d2c"
}

foreach ($r in $Repos) {
  $dir = Join-Path $Cache $r.Name
  if (-not (Test-Path (Join-Path $dir ".git"))) {
    Write-Output "Clonando $($r.Url)…"
    git clone --quiet $r.Url $dir
    if ($LASTEXITCODE -ne 0) { throw "No se pudo clonar $($r.Url)" }
  }
  git -C $dir checkout --quiet $r.Commit
  if ($LASTEXITCODE -ne 0) { throw "No se encontró el commit $($r.Commit) en $($r.Name)" }
  Write-Output "$($r.Name) en el commit $($r.Commit.Substring(0, 7))"
}

foreach ($rel in $Expected.Keys) {
  $file = Join-Path $Cache $rel
  $hash = (Get-FileHash -Algorithm SHA256 $file).Hash.ToLower().Substring(0, 16)
  if ($hash -ne $Expected[$rel]) { throw "SHA-256 distinto en $rel ($hash, se esperaba $($Expected[$rel]))" }
  Write-Output "OK  $rel  sha256:$hash…"
}

# Fotos de referencia de skins (open.mp)
$SkinDir = Join-Path $Root "assets\skins"
New-Item -ItemType Directory -Force -Path $SkinDir | Out-Null
foreach ($id in $Skins) {
  $url = "https://assets.open.mp/assets/images/skins/$id.png"
  $out = Join-Path $SkinDir "$id.png"
  Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $out
  Write-Output "Skin $id  →  assets\skins\$id.png"
}

Write-Output "Fuentes listas en $Cache"
