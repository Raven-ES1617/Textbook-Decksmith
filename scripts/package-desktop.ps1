$ErrorActionPreference = 'Stop'

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$releaseRoot = Join-Path $repoRoot 'release'
$desktopRoot = Join-Path $releaseRoot 'desktop'
$appFolder = Join-Path $desktopRoot 'Textbook Decksmith-win32-x64'
$legacyFolder = Join-Path $desktopRoot 'win-unpacked'
$zipPath = Join-Path $desktopRoot 'Textbook-Decksmith-windows-x64.zip'
$installFile = Join-Path $appFolder 'INSTALL.txt'

function Remove-DirectoryTree([string]$path) {
  if (-not (Test-Path -LiteralPath $path)) {
    return
  }

  $fullPath = [System.IO.Path]::GetFullPath($path)
  $longPath = if ($fullPath.StartsWith('\\?\')) { $fullPath } else { "\\?\$fullPath" }
  [System.IO.Directory]::Delete($longPath, $true)
}

New-Item -ItemType Directory -Path $desktopRoot -Force | Out-Null

if (Test-Path $appFolder) {
  Remove-DirectoryTree $appFolder
}

if (Test-Path $legacyFolder) {
  Remove-DirectoryTree $legacyFolder
}

if (Test-Path $zipPath) {
  Remove-Item $zipPath -Force
}

Push-Location $repoRoot
try {
  $ignorePattern = '^/(android|release|\.idea|\.venv|coverage|scripts|src|public|\.tooling)(/|$)'

  & npx electron-packager . "Textbook Decksmith" `
    --platform=win32 `
    --arch=x64 `
    --out=release/desktop `
    --overwrite `
    --prune=true `
    --ignore=$ignorePattern
}
finally {
  Pop-Location
}

if (-not (Test-Path $appFolder)) {
  throw 'Desktop package folder was not created.'
}

@'
Textbook Decksmith Windows Build

1. Extract the zip to any folder.
2. Run Textbook Decksmith.exe.
3. Enter the OpenRouter key on the first screen.

This is a portable Windows build.
'@ | Set-Content -Path $installFile -Encoding UTF8

Compress-Archive -Path (Join-Path $appFolder '*') -DestinationPath $zipPath -Force
