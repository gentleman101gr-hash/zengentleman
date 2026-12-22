#Requires -RunAsAdministrator
# Lets the Android phone and tablet reach the Zenitor hub on this PC.
netsh advfirewall firewall delete rule name="Zenitor Hub" | Out-Null
netsh advfirewall firewall add rule name="Zenitor Hub" dir=in action=allow protocol=TCP localport=8741
Write-Host "Windows Firewall now allows inbound TCP 8741 for the Zenitor hub."
Write-Host "On the phone or tablet, use the PC Wi-Fi address shown on http://127.0.0.1:8741"
