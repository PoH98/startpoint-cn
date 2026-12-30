@echo off
setlocal
cd /d "%~dp0" || goto failed

node -e "const [major,minor]=process.versions.node.split('.').map(Number); process.exit(major>20 || (major===20 && minor>=12) ? 0 : 1)"
if errorlevel 1 (
    echo Install Node.js 20.12 or newer with npm, then try again.
    goto failed
)

if not exist "node_modules\typescript\bin\tsc" (
    echo Installing dependencies...
    call npm.cmd ci --include=dev
    if errorlevel 1 goto failed
)

if not exist ".env" if not defined ASSET_MODE if not defined CDN_DIR if not exist ".cdn\cn\" (
    echo No local CDN found. Using client-owned mode. Clients must already have game assets.
    set "ASSET_MODE=client-owned"
)

echo Starting Startpoint CN. Press Ctrl+C to stop.
call npm.cmd run dev:cn
if errorlevel 1 goto failed
exit /b 0

:failed
echo Startup failed. Check the messages above.
pause
exit /b 1
