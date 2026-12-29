@echo off
setlocal
cd /d "%~dp0"
title Miruthika Enterprises ERP - First Time Setup
echo ============================================================
echo   Miruthika Enterprises ERP - First Time Setup
echo   Installing dependencies and building frontend...
echo   (Internet connection is required for setup and for Supabase database access)
echo ============================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERROR] Node.js is not installed. Please install Node.js 24 LTS or newer from https://nodejs.org
  pause
  exit /b 1
)

echo [1/3] Installing root tools...
call npm install --no-audit --no-fund
if %errorlevel% neq 0 goto :failed

echo [2/3] Installing server and frontend packages...
call npm run install:all
if %errorlevel% neq 0 goto :failed

rem Ensure esbuild native binary is present even when npm blocks postinstall scripts
if exist "client\node_modules\esbuild\install.js" (
  node "client\node_modules\esbuild\install.js"
)

echo [3/3] Building frontend for single-port use on port 5000...
call npm run build
if %errorlevel% neq 0 goto :failed

if not exist "server\.env" (
  copy /y "server\.env.example" "server\.env" >nul
  echo.
  echo [ACTION NEEDED] Fill in your Supabase credentials in server\.env before starting the ERP.
)

echo.
echo ============================================================
echo   Setup complete! Double-click start-erp.bat to launch the ERP.
echo ============================================================
pause
exit /b 0

:failed
echo.
echo [ERROR] Setup failed. Please check your internet connection and try again.
pause
exit /b 1
