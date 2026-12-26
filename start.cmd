@echo off
rem Opens Someone Else's Sky. Close this window to stop it.
cd /d "%~dp0"
start "" http://127.0.0.1:4350
".venv\Scripts\python.exe" -m sky.app
pause
