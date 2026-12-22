@echo off
cd /d "%~dp0hub"
echo Starting Zenitor hub. Keep this window open.
echo Zen on this PC uses http://127.0.0.1:8741
echo Phone and tablet must use the Phone/tablet hub URL printed below.
echo If Android cannot connect, run windows\allow-lan.ps1 as Administrator.
node server.js
