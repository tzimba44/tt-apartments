@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Install Node.js 24 LTS from https://nodejs.org/en/download then run this file again.
 pause
 exit /b 1
)
node -e "require('node:sqlite')"
if errorlevel 1 (
 echo Install Node.js 24 LTS then reopen this launcher.
 pause
 exit /b 1
)
node server.cjs
pause
