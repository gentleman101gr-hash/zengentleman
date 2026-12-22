#Requires -RunAsAdministrator
netsh advfirewall firewall delete rule name="Zenitor PC Server 8765" | Out-Null
netsh advfirewall firewall add rule name="Zenitor PC Server 8765" dir=in action=allow protocol=TCP localport=8765
Write-Host "Windows Firewall now allows the Zenitor PC server on TCP 8765."
Write-Host "On the phone use the PC Wi-Fi address, for example http://192.168.2.3:8765"
