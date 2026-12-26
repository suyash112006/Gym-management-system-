@echo off
title Plexus Fitness OS
cd /d "d:\project\gym"

echo Starting Plexus Fitness OS...

netstat -ano | findstr ":3000 " | findstr "LISTENING" >nul 2>&1
if %errorlevel%==0 (
    echo Server is already running on http://localhost:3000
    start "" "http://localhost:3000"
    exit /b 0
)

start "Plexus Fitness OS Server" cmd /k "cd /d d:\project\gym && npm run dev"
echo Waiting for server to start...
timeout /t 4 /nobreak >nul
start "" "http://localhost:3000"
exit /b 0
