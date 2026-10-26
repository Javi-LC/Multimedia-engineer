# Downloads a local Windows build linked by ffmpeg.org. No global PATH changes.
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$toolsRoot = Join-Path $projectRoot 'tools'
$archive = Join-Path $toolsRoot 'ffmpeg.7z'
$checksum = Join-Path $toolsRoot 'ffmpeg.7z.sha256'
$extract = Join-Path $toolsRoot 'ffmpeg'
New-Item -ItemType Directory -Force -Path $toolsRoot, $extract | Out-Null
& curl.exe -fSL --output $archive 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.7z'
if ($LASTEXITCODE -ne 0) { throw 'No se pudo descargar FFmpeg.' }
& curl.exe -fSL --output $checksum 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.7z.sha256'
if ($LASTEXITCODE -ne 0) { throw 'No se pudo descargar el checksum.' }
$expectedHash = (Get-Content -LiteralPath $checksum -Raw).Trim().Split(' ')[0]
$actualHash = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash
if ($actualHash -ne $expectedHash) { throw 'El SHA-256 no coincide. No se extraera el archivo.' }
& tar.exe -xf $archive -C $extract
if ($LASTEXITCODE -ne 0) { throw 'No se pudo extraer. Abre el archivo con 7-Zip y selecciona su carpeta bin en la aplicacion.' }
@{ source = 'https://www.gyan.dev/ffmpeg/builds/'; sha256 = $actualHash; retrievedAt = [DateTime]::UtcNow.ToString('o') } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $toolsRoot 'provenance.json') -Encoding UTF8
Write-Host "Motores locales disponibles en $extract (SHA-256: $actualHash)"
