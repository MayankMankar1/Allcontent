@echo off
cd /d "%~dp0"
title Content Automation - keep this window open
where node >nul 2>nul || (echo Node.js is not installed. Get it from https://nodejs.org & pause & exit /b 1)
node server.mjs --open
if errorlevel 1 pause
