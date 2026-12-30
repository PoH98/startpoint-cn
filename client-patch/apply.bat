@echo off
setlocal DisableDelayedExpansion
set "runtime=node.exe"
node.exe -e "process.exit(+process.versions.node.split('.')[0] >= 20 ? 0 : 1)" >nul 2>&1
if not errorlevel 1 goto run
set "runtime=%LOCALAPPDATA%\StartpointCN\client-patch\node-v24.14.0.exe"
if exist "%runtime%" goto run
echo First run: downloading and verifying Node.js for Windows x64...
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -Command ^
    "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue';" ^
    "$dest=$env:runtime; [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($dest)) | Out-Null;" ^
    "$tmp=$dest+'.'+[guid]::NewGuid(); try {" ^
    "Invoke-WebRequest -UseBasicParsing 'https://nodejs.org/dist/v24.14.0/win-x64/node.exe' -OutFile $tmp;" ^
    "if ([BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([IO.File]::ReadAllBytes($tmp))).Replace('-','') -ne '63c259c81e5d472b5f11c8d506070130cb04a1ecf84b80377a34ed6ec9048088') {throw 'Checksum mismatch'};" ^
    "[IO.File]::Move($tmp,$dest) } finally { [IO.File]::Delete($tmp) }"
if errorlevel 1 (
    echo Setup failed. Install Node.js 24 from https://nodejs.org/ and try again.
    pause
    exit /b 1
)
:run
"%runtime%" "%~dp0apply.cjs" %*
set "status=%errorlevel%"
pause
exit /b %status%
