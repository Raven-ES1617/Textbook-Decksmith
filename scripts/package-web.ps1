$ErrorActionPreference = 'Stop'

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$distDir = Join-Path $repoRoot 'dist'
$releaseRoot = Join-Path $repoRoot 'release'
$webRoot = Join-Path $releaseRoot 'web'
$stageRoot = Join-Path $webRoot 'Textbook-Decksmith-web'
$zipPath = Join-Path $webRoot 'Textbook-Decksmith-web.zip'
$installFile = Join-Path $stageRoot 'INSTALL.txt'

if (-not (Test-Path $distDir)) {
  throw 'dist folder is missing. Run npm run build:web first.'
}

if (Test-Path $stageRoot) {
  Remove-Item $stageRoot -Recurse -Force
}

if (Test-Path $zipPath) {
  Remove-Item $zipPath -Force
}

New-Item -ItemType Directory -Path $webRoot -Force | Out-Null
New-Item -ItemType Directory -Path $stageRoot -Force | Out-Null

Copy-Item (Join-Path $distDir '*') $stageRoot -Recurse -Force

@'
Textbook Decksmith Web Release

1. Upload these files to any HTTPS static hosting.
2. Open the site in Chrome or Edge on desktop or Android and choose Install app.
3. On iPhone or iPad open the site in Safari and choose Share -> Add to Home Screen.
4. Open the installed app and enter the OpenRouter key on the first screen.
'@ | Set-Content -Path $installFile -Encoding UTF8

Compress-Archive -Path (Join-Path $stageRoot '*') -DestinationPath $zipPath -Force
