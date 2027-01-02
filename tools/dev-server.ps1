# Servidor para probar TubeLive en el computador, sin instalar nada.
#   http://localhost:8123/   sirve la app
#   http://127.0.0.1:8099/   hace de servicio local de la TV (equivale a service/service.js)
# Abrir http://localhost:8123/app/index.html   Teclas: RePag/AvPag = CH+/CH-, Esc = Volver.

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
[Net.ServicePointManager]::DefaultConnectionLimit = 16

$handler = {
    param($ctx, $root)
    $req = $ctx.Request; $res = $ctx.Response
    try {
        $path = [Uri]::UnescapeDataString($req.Url.AbsolutePath)
        $bytes = $null
        if ($req.Url.Port -eq 8099) {
            $origin = $req.Headers['Origin']
            if ($origin -match '^http://(127\.0\.0\.1|localhost)(:\d+)?$') { $res.AddHeader('Access-Control-Allow-Origin', $origin) }
            if ($req.HttpMethod -eq 'POST' -and $path -match '^/yt/(search|browse|player|next|navigation/resolve_url)$') {
                $endpoint = $matches[1]
                $body = (New-Object IO.StreamReader($req.InputStream, [Text.Encoding]::UTF8)).ReadToEnd() | ConvertFrom-Json
                $fields = if ($body.context) { $body.context.fields }
                $client = @{ client = @{ clientName = 'WEB'; clientVersion = '2.20250101.00.00'; hl = 'es'; gl = 'CL' } }
                $body | Add-Member -NotePropertyName context -NotePropertyValue $client -Force
                $w = [Net.HttpWebRequest]::Create("https://www.youtube.com/youtubei/v1/$endpoint`?prettyPrint=false")
                $w.Method = 'POST'; $w.ContentType = 'application/json'; $w.AutomaticDecompression = 'GZip'; $w.Timeout = 9000
                $w.UserAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'
                if ($fields) { $w.Headers.Add('X-Goog-FieldMask', $fields) }
                $out = [Text.Encoding]::UTF8.GetBytes(($body | ConvertTo-Json -Depth 10 -Compress))
                $s = $w.GetRequestStream(); $s.Write($out, 0, $out.Length); $s.Close()
                try { $reply = $w.GetResponse() }
                catch [Net.WebException] { if ($_.Exception.Response) { $reply = $_.Exception.Response } else { throw } }
                $res.StatusCode = [int]$reply.StatusCode
                $ms = New-Object IO.MemoryStream; $reply.GetResponseStream().CopyTo($ms); $reply.Close()
                $bytes = $ms.ToArray(); $res.ContentType = 'application/json; charset=utf-8'
            } elseif ($req.HttpMethod -eq 'POST' -and $path -eq '/yt/embed') {
                $id = ((New-Object IO.StreamReader($req.InputStream, [Text.Encoding]::UTF8)).ReadToEnd() | ConvertFrom-Json).videoId
                # Lo que se deja ver depende de la dirección de la app.
                if ($id -notmatch '^[\w-]{11}$' -or -not $res.Headers['Access-Control-Allow-Origin']) { $res.StatusCode = 400 }
                else {
                    $w = [Net.HttpWebRequest]::Create("https://www.youtube.com/embed/$id`?enablejsapi=1&origin=$origin")
                    $w.Referer = "$origin/"; $w.AutomaticDecompression = 'GZip'; $w.Timeout = 9000
                    $w.UserAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'
                    $reply = $w.GetResponse()
                    $page = (New-Object IO.StreamReader($reply.GetResponseStream(), [Text.Encoding]::UTF8)).ReadToEnd().Replace('\"', '"'); $reply.Close()
                    $found = [regex]::Match($page, '"previewPlayabilityStatus":\{"status":"(\w+)"').Groups[1].Value
                    $bytes = [Text.Encoding]::UTF8.GetBytes("{""status"":""$found""}"); $res.ContentType = 'application/json; charset=utf-8'
                }
            } else { $res.StatusCode = 404 }
        } elseif ($path -eq '/') {
            $res.Redirect('/app/index.html')
        } else {
            $file = [IO.Path]::GetFullPath((Join-Path $root $path.TrimStart('/')))
            if ($file.StartsWith($root + '\') -and (Test-Path -LiteralPath $file -PathType Leaf)) {
                $types = @{ '.html' = 'text/html'; '.js' = 'application/javascript'; '.css' = 'text/css'; '.json' = 'application/json' }
                $type = $types[[IO.Path]::GetExtension($file)]
                if ($type) { $res.ContentType = "$type; charset=utf-8" }
                $res.AddHeader('Cache-Control', 'no-store')
                $bytes = [IO.File]::ReadAllBytes($file)
            } else { $res.StatusCode = 404 }
        }
        if ($bytes) { $res.ContentLength64 = $bytes.Length; $res.OutputStream.Write($bytes, 0, $bytes.Length) }
    } catch { try { $res.StatusCode = 502 } catch { } }
    finally { try { $res.Close() } catch { } }
}

$pool = [RunspaceFactory]::CreateRunspacePool(1, 8); $pool.Open()
$listener = New-Object Net.HttpListener
$listener.Prefixes.Add('http://localhost:8123/')
$listener.Prefixes.Add('http://127.0.0.1:8123/')
$listener.Prefixes.Add('http://127.0.0.1:8099/')
$listener.Start()
Write-Host 'TubeLive en http://localhost:8123/app/index.html  (Ctrl+C para detener)'
try {
    while ($listener.IsListening) {
        $ctx = $listener.GetContext()
        $ps = [PowerShell]::Create(); $ps.RunspacePool = $pool
        [void]$ps.AddScript($handler).AddArgument($ctx).AddArgument($root)
        [void]$ps.BeginInvoke()
    }
} finally { $listener.Stop(); $pool.Close() }
