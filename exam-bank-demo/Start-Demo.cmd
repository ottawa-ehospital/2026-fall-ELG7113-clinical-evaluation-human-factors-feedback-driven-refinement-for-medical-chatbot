@echo off
setlocal
cd /d "%~dp0"
set "DEMO_PYTHON=%~dp0.venv\Scripts\python.exe"
if exist "%DEMO_PYTHON%" goto start
set "DEMO_BUNDLED=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"
if exist "%DEMO_BUNDLED%" (
    "%DEMO_BUNDLED%" -m venv .venv
) else (
    py -3 -m venv .venv
)
if errorlevel 1 goto failed

:start
"%DEMO_PYTHON%" -c "import streamlit, chromadb, pymupdf, openai, langchain_text_splitters, pydantic, quiz_me, langchain_openai" >nul 2>&1
if errorlevel 1 (
    "%DEMO_PYTHON%" -m pip install -r requirements.txt
    if errorlevel 1 goto failed
)
"%DEMO_PYTHON%" -m streamlit run app.py --server.headless=false
if errorlevel 1 goto failed
exit /b 0

:failed
echo Could not start the demo. Check Python and the dependency installation.
pause
exit /b 1
