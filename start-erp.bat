@echo off
setlocal
cd /d "%~dp0"
title Miruthika Enterprises ERP - Running at http://localhost:5000

if not exist "server\node_modules" (
  echo Server packages are missing. Please run setup.bat first.
  pause
  exit /b 1
)

if not exist "client\dist\index.html" (
  echo Frontend build is missing. Building now...
  call npm run build
  if %errorlevel% neq 0 (
    echo Build failed. Please run setup.bat.
    pause
    exit /b 1
  )
)

if not exist "server\.env" (
  echo [ERROR] server\.env is missing. Please create server\.env with your Supabase database credentials.
  pause
  exit /b 1
)

echo ============================================================
echo   Miruthika Enterprises ERP is starting...
echo   Database: Supabase Cloud PostgreSQL (internet required)
echo   Open your browser at: http://localhost:5000
echo.
echo   Keep this window open while using the ERP.
echo   Close this window (or press Ctrl+C) to stop the application.
echo ============================================================
echo.

start "" /b cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:5000"
node server\src\index.js

echo.
echo The Miruthika ERP server has stopped.
pause
