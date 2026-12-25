@echo off
chcp 65001 >nul
title EstudioApp — Asistente Personal de Materias (Gemini API)
cd /d "%~dp0"

if not exist "node_modules" (
  echo Instalando dependencias por primera vez...
  call npm install
)

if not exist ".next\BUILD_ID" (
  echo Compilando EstudioApp por primera vez...
  call npm run build
)

echo.
echo Iniciando EstudioApp en http://localhost:3000 ...
echo (Deja esta ventana abierta mientras estudias; cerrala al terminar)
echo.

start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:3000"
call npm run start
pause
