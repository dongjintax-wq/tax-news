@echo off
chcp 65001 >nul
title Tax News
cd /d "%~dp0"
node server.js --open
if errorlevel 1 pause
