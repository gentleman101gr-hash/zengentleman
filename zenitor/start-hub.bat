@echo off
cd /d "%~dp0hub"
echo Starting Zenitor hub on this Windows PC. Keep this window open.
echo.
echo On this PC, open http://127.0.0.1:8741
echo Windows and Zen should use http://127.0.0.1:8741
echo.
echo Phone and tablet must use this PC's Wi-Fi IPv4 address:
ipconfig | findstr /i "IPv4"
echo Example: if IPv4 is 192.168.2.20, enter http://192.168.2.20:8741
echo Do not use 127.0.0.1 or 172.30.0.2 on the phone.
echo If the phone cannot connect, run windows\allow-lan.ps1 as Administrator.
echo.
node server.js
