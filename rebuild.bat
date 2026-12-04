@echo off
rem Recompila el frontend. Hay que correrlo despues de tocar algo en frontend\src.
cd /d "%~dp0frontend"
call npm run build
echo.
echo Listo. Recarga la app en el navegador o el telefono.
pause
