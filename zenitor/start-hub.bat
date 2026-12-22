@echo off
cd /d "%~dp0"
echo Zenitor PC hub
echo.
echo The Windows app now hosts the hub itself. You do not need Node.js.
echo 1. Close the old Zenitor window.
echo 2. Run dist\Zenitor.exe from this folder.
echo 3. On this PC open http://127.0.0.1:8742
echo 4. On the phone use the PC Wi-Fi address with port 8742, for example http://192.168.2.3:8742
echo.
ipconfig | findstr /i "IPv4"
echo.
if exist "%~dp0dist\Zenitor.exe" (
  start "" "%~dp0dist\Zenitor.exe"
) else if exist "%~dp0windows\dist\Zenitor.exe" (
  start "" "%~dp0windows\dist\Zenitor.exe"
) else (
  echo Zenitor.exe was not found. Download the new Zenitor.exe and run it.
)
echo.
echo If http://127.0.0.1:8742 still does not open, the new Zenitor.exe is not running.
pause
