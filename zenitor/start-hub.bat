@echo off
cd /d "%~dp0hub"
set ZENITOR_PORT=8742
echo Starting Zenitor hub on this Windows PC, port 8742. Keep this window open.
echo Port 8741 is left free because that port is often the cloud dashboard forward.
echo.
echo On this PC, open http://127.0.0.1:8742
echo Windows and Zen should use http://127.0.0.1:8742
echo.
echo Phone and tablet must use this PC's Wi-Fi IPv4 address and port 8742:
ipconfig | findstr /i "IPv4"
echo Example: if IPv4 is 192.168.2.3, enter http://192.168.2.3:8742
echo Do not use 127.0.0.1, 172.30.0.2, or port 8741 on the phone.
echo.
netsh advfirewall firewall delete rule name="Zenitor Hub 8742" >nul 2>&1
netsh advfirewall firewall add rule name="Zenitor Hub 8742" dir=in action=allow protocol=TCP localport=8742 >nul 2>&1
if errorlevel 1 (
  echo Could not open the firewall automatically. Right-click windows\allow-lan.ps1 and Run as administrator.
) else (
  echo Firewall rule for port 8742 is in place.
)
echo.
node server.js
