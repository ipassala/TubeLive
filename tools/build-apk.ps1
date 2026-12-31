# Genera dist\TubeLive.apk: TubeLive para Android TV, con la misma página de la TV Samsung.
#   powershell -ExecutionPolicy Bypass -File tools\build-apk.ps1
#
# Usa herramientas portátiles, descomprimidas dentro de la carpeta .tubelive del usuario (o de -Tools):
#   JDK 17              https://adoptium.net
#   build-tools y platform de Android    https://dl.google.com/android/repository/
#
# Ahí mismo queda tubelive.keystore, la firma, que se crea la primera vez. Android solo acepta una
# actualización firmada con el mismo archivo: hay que conservarlo, y no va en el repositorio.

param([string]$Tools = (Join-Path $env:USERPROFILE '.tubelive'))

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$utf8 = New-Object Text.UTF8Encoding $false

function Find-Tool($file) {
    $found = Get-ChildItem $Tools -Recurse -Filter $file -File -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $found) { throw "No encontré $file en $Tools. Revisa qué hay que descargar al comienzo de este archivo." }
    $found.FullName
}
function Invoke-Tool($exe) {
    # Los avisos de Java salen por la vía de errores: lo que importa es el código de salida.
    $ErrorActionPreference = 'Continue'
    & $exe @args
    if ($LASTEXITCODE) { throw "Falló $(Split-Path -Leaf $exe) ($LASTEXITCODE)" }
}

$javac = Find-Tool 'javac.exe'
$java = Join-Path (Split-Path $javac) 'java.exe'
$keytool = Join-Path (Split-Path $javac) 'keytool.exe'
$aapt2 = Find-Tool 'aapt2.exe'
$sdk = Split-Path $aapt2
$androidJar = Find-Tool 'android.jar'

$version = ([IO.File]::ReadAllText((Join-Path $root 'package.json'), $utf8) | ConvertFrom-Json).version
$parts = $version.Split('.')
$code = [int]$parts[0] * 10000 + [int]$parts[1] * 100 + [int]$parts[2]

$dist = Join-Path $root 'dist'
$work = Join-Path $dist 'apk'
if (Test-Path $work) { Remove-Item $work -Recurse -Force }
[void](New-Item -ItemType Directory -Force "$work\files\assets", "$work\classes")
Copy-Item (Join-Path $root 'app') "$work\files\assets\app" -Recurse

Invoke-Tool $aapt2 compile --dir "$root\android\res" -o "$work\res.zip"
Invoke-Tool $aapt2 link -o "$work\base.apk" -I $androidJar --manifest "$root\android\AndroidManifest.xml" `
    --min-sdk-version 21 --target-sdk-version 34 --version-code $code --version-name $version "$work\res.zip"

$sources = Get-ChildItem "$root\android\src" -Recurse -Filter *.java | ForEach-Object { $_.FullName }
Invoke-Tool $javac -encoding UTF-8 -source 8 -target 8 '-Xlint:all,-options,-serial' -bootclasspath $androidJar -d "$work\classes" @sources
$classes = Get-ChildItem "$work\classes" -Recurse -Filter *.class | ForEach-Object { $_.FullName }
Invoke-Tool $java -cp "$sdk\lib\d8.jar" com.android.tools.r8.D8 --release --min-api 21 --lib $androidJar --output "$work\files" @classes

# aapt2 guardaría la página con barras invertidas, y Android no la encontraría.
Push-Location "$work\files"
try {
    $names = Get-ChildItem . -Recurse -File | ForEach-Object { (Resolve-Path $_.FullName -Relative).Substring(2).Replace('\', '/') }
    Invoke-Tool "$sdk\aapt.exe" add "$work\base.apk" @names | Out-Null
} finally { Pop-Location }
$inside = & "$sdk\aapt.exe" list "$work\base.apk"
foreach ($name in $names) { if ($inside -cnotcontains $name) { throw "No quedó en el paquete: $name" } }
Invoke-Tool "$sdk\zipalign.exe" -p -f 4 "$work\base.apk" "$work\aligned.apk"

# La contraseña es la que usa Android para pruebas: lo que hay que cuidar es el archivo.
$keystore = Join-Path $Tools 'tubelive.keystore'
if (-not (Test-Path $keystore)) {
    Invoke-Tool $keytool -genkeypair -keystore $keystore -storetype PKCS12 -storepass android -keypass android -alias tubelive `
        -keyalg RSA -keysize 2048 -validity 10950 -dname 'CN=TubeLive'
    Write-Host "Firma nueva: $keystore. Consérvala para poder actualizar la app."
}
$target = Join-Path $dist 'TubeLive.apk'
Invoke-Tool $java -jar "$sdk\lib\apksigner.jar" sign --ks $keystore --ks-pass pass:android --ks-key-alias tubelive --v4-signing-enabled false --out $target "$work\aligned.apk"
Invoke-Tool $java -jar "$sdk\lib\apksigner.jar" verify --min-sdk-version 21 $target
Remove-Item $work -Recurse -Force
Write-Host "Listo: $target ($version, $([math]::Round((Get-Item $target).Length / 1KB)) KB)"
