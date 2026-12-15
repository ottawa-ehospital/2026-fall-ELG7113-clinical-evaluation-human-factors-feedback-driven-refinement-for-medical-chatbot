@echo off
setlocal
cd /d "%~dp0"
if exist "scripts\launch.mjs" goto findnode
echo The Eval Lab project folder was not found. Run this file from the project folder.
pause
exit /b 1
:findnode
set "EVAL_NODE=%~dp0runtime\node.exe"
if exist "%EVAL_NODE%" goto ready
set "EVAL_NODE=node.exe"
where node.exe >nul 2>nul
if not errorlevel 1 goto ready
echo Node.js was not found. Restore runtime\node.exe or install Node.js 22 or newer.
pause
exit /b 1
:ready
"%EVAL_NODE%" -e "if(Number(process.versions.node.split('.')[0]) < 22) process.exit(1)"
if not errorlevel 1 goto startapp
echo Node.js 22 or newer is required.
pause
exit /b 1
:startapp
if not defined PORT set "PORT=4173"
"%EVAL_NODE%" scripts\launch.mjs %*
if not errorlevel 1 exit /b 0
echo.
echo The app did not start. Read the message above.
pause
exit /b 1
