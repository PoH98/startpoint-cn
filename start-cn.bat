@echo off
setlocal
cd /d "%~dp0" || goto failed

node -e "const [major,minor]=process.versions.node.split('.').map(Number); process.exit((major>22 || (major===22 && minor>=14)) && Number(process.versions.napi)>=10 ? 0 : 1)"
if errorlevel 1 (
    echo Install Node.js 22.14 or newer with Node-API 10 and npm, then try again.
    goto failed
)

node -e "require.resolve('tsc7/package.json'); require('better-sqlite3')(':memory:').close()" 2>nul
if errorlevel 1 (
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
