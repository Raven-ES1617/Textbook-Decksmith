$ErrorActionPreference = 'Stop'

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$androidRoot = Join-Path $repoRoot 'android'
$toolingRoot = Join-Path $repoRoot '.tooling'
$jdkRoot = Join-Path $toolingRoot 'jdk21'
$sdkRoot = Join-Path $toolingRoot 'android-sdk'
$releaseRoot = Join-Path $repoRoot 'release'
$androidReleaseRoot = Join-Path $releaseRoot 'android'
$apkSource = Join-Path $androidRoot 'app\build\outputs\apk\debug\app-debug.apk'
$apkTarget = Join-Path $androidReleaseRoot 'Textbook-Decksmith-android-debug.apk'
$zipTarget = Join-Path $androidReleaseRoot 'Textbook-Decksmith-android-debug.zip'
$installFile = Join-Path $androidReleaseRoot 'INSTALL.txt'
$sdkManager = Join-Path $sdkRoot 'cmdline-tools\latest\bin\sdkmanager.bat'
$localProperties = Join-Path $androidRoot 'local.properties'

$jdkHome = Get-ChildItem $jdkRoot -Directory | Select-Object -First 1
if (-not $jdkHome) {
  throw 'JDK 21 was not found in .tooling\jdk21. Download or extract a JDK 21 build before running dist:android.'
}

if (-not (Test-Path $sdkManager)) {
  throw 'Android SDK command line tools were not found in .tooling\android-sdk.'
}

$env:JAVA_HOME = $jdkHome.FullName
$env:PATH = "$($env:JAVA_HOME)\bin;$env:PATH"

New-Item -ItemType Directory -Path $androidReleaseRoot -Force | Out-Null

$escapedSdkRoot = $sdkRoot -replace '\\', '\\'
"sdk.dir=$escapedSdkRoot" | Set-Content -Path $localProperties -Encoding ASCII

$requiredPackages = @(
  'platform-tools',
  'platforms;android-36',
  'build-tools;36.0.0'
)

$hasPlatformTools = Test-Path (Join-Path $sdkRoot 'platform-tools')
$hasPlatform = Test-Path (Join-Path $sdkRoot 'platforms\android-36')
$hasBuildTools = Test-Path (Join-Path $sdkRoot 'build-tools\36.0.0')

if (-not ($hasPlatformTools -and $hasPlatform -and $hasBuildTools)) {
  & $sdkManager --sdk_root=$sdkRoot $requiredPackages
}

Push-Location $repoRoot
try {
  & npm run build:web
  if ($LASTEXITCODE -ne 0) {
    throw 'Web build failed.'
  }

  & npx cap sync android
  if ($LASTEXITCODE -ne 0) {
    throw 'Capacitor sync failed.'
  }
}
finally {
  Pop-Location
}

Push-Location $androidRoot
try {
  & .\gradlew.bat assembleDebug
  if ($LASTEXITCODE -ne 0) {
    throw 'Android debug build failed.'
  }
}
finally {
  Pop-Location
}

if (-not (Test-Path $apkSource)) {
  throw 'Android APK was not created.'
}

if (Test-Path $apkTarget) {
  Remove-Item $apkTarget -Force
}

if (Test-Path $zipTarget) {
  Remove-Item $zipTarget -Force
}

Copy-Item $apkSource $apkTarget -Force

@'
Textbook Decksmith Android Build

1. Copy the APK to your Android phone.
2. Open the file and allow installation from unknown sources if Android asks.
3. Install the app and launch Textbook Decksmith.
4. Enter the OpenRouter key on the first screen.

This APK is a local Android build and does not require hosting.
'@ | Set-Content -Path $installFile -Encoding UTF8

Compress-Archive -Path $apkTarget, $installFile -DestinationPath $zipTarget -Force
