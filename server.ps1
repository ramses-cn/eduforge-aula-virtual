# EduForge Enterprise V6 — Local Persistence & Static Web Server (PowerShell)

$port = 3000
Set-Location $PSScriptRoot
$dbFile = Join-Path $PSScriptRoot "database.json"
$rootFull = [System.IO.Path]::GetFullPath($PSScriptRoot)
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Get-DBRaw {
    if (Test-Path $dbFile) {
        return [System.IO.File]::ReadAllText($dbFile, [System.Text.Encoding]::UTF8)
    }
    return "{}"
}

function Send-JSONRaw($response, $jsonString, $statusCode = 200) {
    $response.StatusCode = $statusCode
    $response.ContentType = "application/json; charset=utf-8"
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($jsonString)
    $response.ContentLength64 = $bytes.Length
    $response.OutputStream.Write($bytes, 0, $bytes.Length)
}

function Send-JSONObj($response, $obj, $statusCode = 200) {
    $json = ConvertTo-Json $obj -Depth 50 -Compress
    Send-JSONRaw $response $json $statusCode
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$port/")

try {
    $listener.Start()
    Write-Host "=============================================" -ForegroundColor Green
    Write-Host "EduForge Enterprise V6 Server -> http://localhost:$port" -ForegroundColor Cyan
    Write-Host "Database: $dbFile"
    Write-Host "=============================================" -ForegroundColor Green
} catch {
    Write-Host "Error starting server: $_" -ForegroundColor Red
    exit 1
}

while ($listener.IsListening) {
    $response = $null
    try {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response

        $response.Headers.Add("Access-Control-Allow-Origin", "*")
        $response.Headers.Add("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        $response.Headers.Add("Access-Control-Allow-Headers", "Content-Type")
        $response.Headers.Add("Cache-Control", "no-store, no-cache, must-revalidate")

        if ($request.HttpMethod -eq "OPTIONS") {
            $response.StatusCode = 200
            $response.Close()
            continue
        }

        $path = $request.Url.LocalPath

        if ($path -eq "/api/health") {
            Send-JSONObj $response @{ ok = $true; version = "6.0.0"; mode = "local-disk" }
            $response.Close()
            continue
        }

        if ($path -eq "/api/db" -and $request.HttpMethod -eq "GET") {
            $raw = Get-DBRaw
            Send-JSONRaw $response $raw 200
            $response.Close()
            continue
        }

        if ($path -eq "/api/db" -and $request.HttpMethod -eq "POST") {
            $reader = New-Object System.IO.StreamReader($request.InputStream, [System.Text.Encoding]::UTF8)
            $body = $reader.ReadToEnd()
            $reader.Close()
            $null = ConvertFrom-Json $body
            [System.IO.File]::WriteAllText($dbFile, $body, $utf8NoBom)
            Send-JSONObj $response @{ success = $true }
            $response.Close()
            continue
        }

        if ($path -eq "/api/admin/settings" -and $request.HttpMethod -eq "GET") {
            $db = ConvertFrom-Json (Get-DBRaw)
            Send-JSONObj $response $db.settings 200
            $response.Close()
            continue
        }

        if ($path -eq "/api/certificates/validate" -and $request.HttpMethod -eq "GET") {
            $db = ConvertFrom-Json (Get-DBRaw)
            $code = $request.QueryString["code"]
            if ($code) { $code = $code.Trim().ToUpper() }
            if ($code -and $db.certificates.$code) {
                Send-JSONObj $response $db.certificates.$code 200
            } else {
                Send-JSONObj $response @{ error = "Certificado no encontrado" } 404
            }
            $response.Close()
            continue
        }

        if ($path.StartsWith("/api/")) {
            Send-JSONObj $response @{ error = "Ruta API no encontrada" } 404
            $response.Close()
            continue
        }

        # Serve static files safely with canonical path check
        if ($path -eq "/" -or $path -eq "") {
            $path = "/index.html"
        }

        $decodedPath = [System.Uri]::UnescapeDataString($path).TrimStart('/')
        $candidatePath = [System.IO.Path]::GetFullPath((Join-Path $rootFull $decodedPath))

        if (-not $candidatePath.StartsWith($rootFull, [System.StringComparison]::OrdinalIgnoreCase)) {
            $response.StatusCode = 403
            $errBytes = [System.Text.Encoding]::UTF8.GetBytes("403 Forbidden")
            $response.ContentType = "text/plain; charset=utf-8"
            $response.ContentLength64 = $errBytes.Length
            $response.OutputStream.Write($errBytes, 0, $errBytes.Length)
        } elseif (Test-Path $candidatePath -PathType Leaf) {
            $bytes = [System.IO.File]::ReadAllBytes($candidatePath)
            $ext = [System.IO.Path]::GetExtension($candidatePath).ToLower()
            $contentType = switch ($ext) {
                ".html" { "text/html; charset=utf-8" }
                ".css"  { "text/css; charset=utf-8" }
                ".js"   { "application/javascript; charset=utf-8" }
                ".json" { "application/json; charset=utf-8" }
                ".png"  { "image/png" }
                ".jpg"  { "image/jpeg" }
                ".jpeg" { "image/jpeg" }
                ".svg"  { "image/svg+xml" }
                default { "application/octet-stream" }
            }
            $response.ContentType = $contentType
            $response.ContentLength64 = $bytes.Length
            $response.OutputStream.Write($bytes, 0, $bytes.Length)
        } else {
            $indexFile = Join-Path $rootFull "index.html"
            if (-not $decodedPath.Contains(".") -and (Test-Path $indexFile)) {
                $bytes = [System.IO.File]::ReadAllBytes($indexFile)
                $response.ContentType = "text/html; charset=utf-8"
                $response.ContentLength64 = $bytes.Length
                $response.OutputStream.Write($bytes, 0, $bytes.Length)
            } else {
                $response.StatusCode = 404
                $errBytes = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
                $response.ContentType = "text/plain; charset=utf-8"
                $response.ContentLength64 = $errBytes.Length
                $response.OutputStream.Write($errBytes, 0, $errBytes.Length)
            }
        }
    } catch {
        Write-Host "$(Get-Date -Format 'HH:mm:ss') - Error: $_" -ForegroundColor Red
        if ($null -ne $response) {
            try {
                Send-JSONObj $response @{ error = "Error interno del servidor" } 500
            } catch {}
        }
    } finally {
        if ($null -ne $response) {
            try { $response.Close() } catch {}
        }
    }
}
