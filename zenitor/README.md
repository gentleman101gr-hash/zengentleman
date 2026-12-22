# Zenitor

Zenitor is a personal activity monitor for your own Windows 11 PC, Android phone, Android tablet, and Zen Browser. It records what you do at the app, window, and site level, proposes automations once a day, runs each proposal as a one-day trial, then reports what happened so you can keep, change, or drop it.

## Pieces

| Folder | Role |
| --- | --- |
| `hub/` | Local hub, dashboard, daily analysis, trials, reports |
| `windows/` | Native Windows 11 monitor, portable EXE, service install button |
| `android/` | Native Android app for phone and tablet |
| `extension/` | Firefox / Zen WebExtension, including a sidebar for the whole ecosystem |
| `zen-mod/` | Zen Mods customization |
| `zen-labs/` | Labs / `about:config` pack for Zen features |

## What it records

- Windows: foreground app, window title, idle, lock/unlock
- Android: foreground app, screen on/off, charging
- Zen / Firefox: tab URL, title, time, container, pin, idle, plus Glance / Split View / Compact Mode / workspace marks

## What it never records

Keystrokes, passwords, clipboard contents, screenshots, form fields, page body text, notification bodies, SMS, or call audio.

## Get the files

Download [Zenitor.zip](https://github.com/gentleman101gr-hash/zengentleman/raw/cursor/zenitor-ecosystem-037f/zenitor/dist/Zenitor.zip), unzip it, and open the `Zenitor` folder. `OPEN-ME.txt` lists the install steps.

## Start the PC server

Your Windows PC is the Zenitor server. Run `Zenitor.exe`. The window starts the server, shows the pairing token, and has **Start PC server**, **Stop PC server**, and **Open dashboard**.

On the PC, open the address shown in the Zenitor window. That is usually the PC Wi-Fi address, for example `http://192.168.2.3:8765`. The phone and tablet use that same PC address.

Load **sample day** on the dashboard to see the trial and report flow before the real devices are connected.

## Windows 11

1. Run `Zenitor.exe`. It is both the PC server and the Windows monitor. The portable build needs the [.NET 8 Desktop Runtime](https://dotnet.microsoft.com/download/dotnet/8.0).
2. Use **Start PC server** and **Stop PC server** in the Zenitor window to control the server.
3. Press **Install service** after running as Administrator if you want Zenitor to start with Windows.
4. To rebuild on Windows:

```powershell
cd zenitor\windows
.\build.ps1
```

## Android phone and tablet

1. Install `zenitor/dist/zenitor-android.apk`, or rebuild with `./gradlew assembleDebug` in `zenitor/android`. Uninstall the old Zenitor app first if it is already installed.
2. Grant **Usage access** and allow notifications.
3. On the PC, run `Zenitor.exe` and confirm the window says the PC server is running. Open the address shown in that window, usually `http://192.168.2.3:8765`.
4. On the phone, enter `http://192.168.2.3:8765` if that is the PC Wi-Fi address, plus the token shown in the Zenitor window.
5. Press **Test hub connection**, then **Start monitoring**.

The phone and tablet must be on the same Wi-Fi as the PC and must connect directly to the Windows PC server on port 8765.

## Zen Browser

1. Zen will not permanently install the unsigned XPI. Open `about:debugging` → This Zen → **Load Temporary Add-on** → choose `zenitor/extension/manifest.json`.
2. Keep Zenitor.exe running on the same PC. Click the Zenitor toolbar button, then **Connect to hub**. The extension connects to the PC server and can read the local pairing token automatically. If localhost does not answer, set the hub URL to the PC Wi-Fi address, for example `http://192.168.2.3:8765`.
3. If it says token missing, open Settings and paste the token from the dashboard.
4. Open the Zenitor sidebar to watch the whole ecosystem.
4. Apply `zenitor/zen-labs/user.js` for Labs, Glance, Split View, Compact Mode, and workspaces.
5. Sideload `zenitor/zen-mod` so the Zenitor badge is visible in the Zen chrome.

## Daily loop

1. Devices send activity to the hub.
2. Once a day, or when you press **Analyze now**, Zenitor proposes automations from the last 24 hours.
3. Each proposal runs as a trial for one day.
4. The report describes what the automation is, how often it fired, and what it could be useful for.
5. You choose Keep, Change, or Drop.
