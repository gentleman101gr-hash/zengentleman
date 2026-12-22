# Build a portable Windows 11 Zenitor monitor.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
dotnet publish "$root\Zenitor.Monitor\Zenitor.Monitor.csproj" -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -o "$root\dist"
Write-Host "Portable build: $root\dist\Zenitor.exe"
Write-Host "Start the hub first:  node ..\hub\server.js"
Write-Host "Then run Zenitor.exe. Use Install service after Run as administrator."
