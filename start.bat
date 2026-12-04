@echo off
rem Arranque manual (con ventana visible, para ver logs).
cd /d "%~dp0backend"
venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
pause
