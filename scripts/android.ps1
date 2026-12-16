$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
node scripts/web.mjs --native
if ($LASTEXITCODE) {throw 'web'}
& .\node_modules\.bin\cap.cmd sync android
if ($LASTEXITCODE) {throw 'cap sync'}
$stage = Join-Path ([System.IO.Path]::GetTempPath()) ('Qubit-' + [guid]::NewGuid().ToString('N'))
if ($env:QUBIT_STAGE) {$stage=Join-Path $env:QUBIT_STAGE ('Qubit-' + [guid]::NewGuid().ToString('N'))}
New-Item -ItemType Directory -Path $stage | Out-Null
New-Item -ItemType Junction -Path "$stage\node_modules" -Target (Resolve-Path node_modules) | Out-Null
robocopy android "$stage\android" /E /XD .gradle build | Out-Null
if ($LASTEXITCODE -ge 8) {throw 'copy'}
Push-Location "$stage\android"
try {
  & .\gradlew.bat assembleDebug --max-workers=3
  if ($LASTEXITCODE) {throw 'gradle'}
} finally { Pop-Location }
Copy-Item "$stage\android\app\build\outputs\apk\debug\app-debug.apk" dist/Qubit-debug.apk
Write-Output "Android debug build at $stage"
