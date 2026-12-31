# Genera dist\TubeLive.wgt: TubeLive como app independiente, sin GitHub ni TizenBrew.
#   powershell -ExecutionPolicy Bypass -File tools\build-wgt.ps1
# El paquete sale sin firma: Apps2Samsung lo firma con la cuenta Samsung al instalarlo.

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$utf8 = New-Object Text.UTF8Encoding $false
Add-Type -AssemblyName System.IO.Compression

function Read-Text($relative) { [IO.File]::ReadAllText((Join-Path $root $relative), $utf8) }

$package = Read-Text 'package.json' | ConvertFrom-Json

# Los archivos de la app van dentro del servicio, que los sirve por http.
$types = @{ '.html' = 'text/html'; '.js' = 'application/javascript'; '.css' = 'text/css' }
$files = [ordered]@{}
Get-ChildItem (Join-Path $root 'app') -Recurse -File | Sort-Object FullName | ForEach-Object {
    $type = $types[$_.Extension]
    if (-not $type) { throw "Tipo de archivo sin soporte en el paquete: $($_.FullName)" }
    $url = $_.FullName.Substring($root.Length).Replace('\', '/')
    $files[$url] = [ordered]@{ type = $type; text = [IO.File]::ReadAllText($_.FullName, $utf8) }
}
$service = @(
    "'use strict';"
    'var FILES = ' + ($files | ConvertTo-Json -Depth 4 -Compress) + ';'
    'module.exports.onStart = function () {'
    (Read-Text 'service\service.js')
    (Read-Text 'wgt\static.js')
    '};'
) -join "`n"

$keys = ($package.keys | ForEach-Object { "'$_'" }) -join ', '
$launcher = (Read-Text 'wgt\index.html').Replace('/*KEYS*/', $keys)
$config = (Read-Text 'wgt\config.xml') -replace '(<widget [^>]*\bversion=")[^"]+', ('${1}' + $package.version)

$dist = Join-Path $root 'dist'
[void](New-Item -ItemType Directory -Force $dist)
$target = Join-Path $dist 'TubeLive.wgt'
$stream = [IO.File]::Create($target)
$zip = New-Object IO.Compression.ZipArchive($stream, [IO.Compression.ZipArchiveMode]::Create)
try {
    $entries = [ordered]@{
        'config.xml' = $utf8.GetBytes($config)
        'index.html' = $utf8.GetBytes($launcher)
        'service.js' = $utf8.GetBytes($service)
        'icon.png'   = [IO.File]::ReadAllBytes((Join-Path $root 'wgt\icon.png'))
    }
    foreach ($name in $entries.Keys) {
        $out = $zip.CreateEntry($name).Open()
        $out.Write($entries[$name], 0, $entries[$name].Length)
        $out.Close()
    }
} finally { $zip.Dispose(); $stream.Dispose() }
Write-Host "Listo: $target ($([math]::Round((Get-Item $target).Length / 1KB)) KB)"
