@echo off
REM Quick Start Script for FinTechPay Payment System
REM Run this script to start the payment server

echo.
echo =========================================
echo   FinTechPay - Payment System
echo =========================================
echo.

REM Check if Node.js is installed
node --version >nul 2>&1
if errorlevel 1 (
    echo Error: Node.js is not installed
    echo Download from: https://nodejs.org/
    pause
    exit /b 1
)

echo ✓ Node.js found: 
node --version
echo.

REM Check if npm is installed
npm --version >nul 2>&1
if errorlevel 1 (
    echo Error: npm is not installed
    pause
    exit /b 1
)

echo ✓ npm found:
npm --version
echo.

REM Check if node_modules exists
if not exist "node_modules" (
    echo Installing dependencies...
    call npm install
    echo.
)

REM Check if .env file exists
if not exist ".env" (
    echo Warning: .env file not found!
    echo.
    echo Please create .env file with your Stripe keys:
    echo.
    echo   STRIPE_PUBLISHABLE_KEY=pk_test_YOUR_KEY
    echo   STRIPE_SECRET_KEY=sk_test_YOUR_KEY
    echo.
    echo Get your keys from: https://dashboard.stripe.com/apikeys
    echo.
    pause
)

echo =========================================
echo   Starting Payment Server
echo =========================================
echo.
echo Server will run on: http://localhost:3000
echo Payment page: http://localhost:3000/index.html
echo.
echo Press Ctrl+C to stop the server
echo.

REM Start the server
call npm start

pause
