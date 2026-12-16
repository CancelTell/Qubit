@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 24 from nodejs.org & pause & exit /b 1)
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:3131"
node server.mjs
pause
