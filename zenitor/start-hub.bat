@echo off
cd /d "%~dp0"
echo Zenitor PC server
echo.
echo Your Windows PC is the server. Zenitor.exe starts it.
echo 1. Close any old Zenitor window.
echo 2. Run Zenitor.exe
echo 3. Press Start PC server if it is not already running.
echo 4. On this PC open the address shown in the Zenitor window, usually http://192.168.2.3:8765
echo 5. On the phone use the PC Wi-Fi address with port 8765, for example http://192.168.2.3:8765
echo.
ipconfig | findstr /i "IPv4"
echo.
if exist "%~dp0Zenitor.exe" (
  start "" "%~dp0Zenitor.exe"
) else if exist "%~dp0dist\Zenitor.exe" (
  start "" "%~dp0dist\Zenitor.exe"
) else (
  echo Zenitor.exe was not found next to this file.
)
pause
