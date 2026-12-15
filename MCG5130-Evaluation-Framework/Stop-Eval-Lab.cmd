@echo off
setlocal
cd /d "%~dp0"
set "EVAL_NODE=%~dp0runtime\node.exe"
if exist "%EVAL_NODE%" goto stopapp
set "EVAL_NODE=node.exe"
:stopapp
"%EVAL_NODE%" scripts\launch.mjs --stop
if not errorlevel 1 exit /b 0
pause
exit /b 1
