#Requires -RunAsAdministrator
$exe = Join-Path $PSScriptRoot "dist\Zenitor.exe"
if (-not (Test-Path $exe)) { throw "Build first with .\build.ps1" }
sc.exe stop ZenitorMonitor | Out-Null
sc.exe delete ZenitorMonitor | Out-Null
sc.exe create ZenitorMonitor binPath= "`"$exe`" --service" start= auto DisplayName= "Zenitor Monitor"
sc.exe description ZenitorMonitor "Zenitor activity monitor. Starts with Windows."
sc.exe start ZenitorMonitor
Write-Host "ZenitorMonitor service installed and started."
