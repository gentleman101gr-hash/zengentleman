#Requires -RunAsAdministrator
# Lets the Android phone and tablet reach the Zenitor hub on this PC.
netsh advfirewall firewall delete rule name="Zenitor Hub" | Out-Null
netsh advfirewall firewall delete rule name="Zenitor Hub 8742" | Out-Null
netsh advfirewall firewall add rule name="Zenitor Hub" dir=in action=allow protocol=TCP localport=8741
netsh advfirewall firewall add rule name="Zenitor Hub 8742" dir=in action=allow protocol=TCP localport=8742
Write-Host "Windows Firewall now allows inbound TCP 8741 and 8742 for the Zenitor hub."
Write-Host "Start zenitor\start-hub.bat, then on the phone use http://192.168.2.3:8742"
