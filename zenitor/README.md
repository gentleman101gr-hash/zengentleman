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

## Start the hub

```sh
cd zenitor/hub
node server.js
```

Open `http://127.0.0.1:8741`. The pairing token is printed in the console and filled in automatically on the same machine.

Load **sample day** on the dashboard to see the trial and report flow before the real devices are connected.

## Windows 11

1. Install Node.js and start the hub.
2. Build the portable app on Windows:

```powershell
cd zenitor\windows
.\build.ps1
```

3. Run `dist\Zenitor.exe`. A portable `Zenitor.exe` is also in `zenitor/dist/`. That build needs the [.NET 8 Desktop Runtime](https://dotnet.microsoft.com/download/dotnet/8.0). `build.ps1` makes a self-contained EXE that does not need a separate runtime.
4. Press **Install service** after running as Administrator if you want Zenitor to start with Windows.

## Android phone and tablet

1. Install `zenitor/dist/zenitor-android.apk`, or rebuild with `./gradlew assembleDebug` in `zenitor/android`.
2. Grant **Usage access**.
3. Enter the PC hub URL, for example `http://192.168.1.10:8741`, and the pairing token.
4. Start monitoring. The same APK detects phone vs tablet.

The hub must be reachable on the LAN. Allow port 8741 through Windows Firewall.

## Zen Browser

1. Open `about:debugging` → This Firefox / Zen → Load Temporary Add-on → `zenitor/extension/manifest.json`, or install `zenitor/dist/zenitor-zen.xpi`.
2. Paste the hub token in the extension settings.
3. Open the Zenitor sidebar to watch the whole ecosystem.
4. Apply `zenitor/zen-labs/user.js` for Labs, Glance, Split View, Compact Mode, and workspaces.
5. Sideload `zenitor/zen-mod` so the Zenitor badge is visible in the Zen chrome.

## Daily loop

1. Devices send activity to the hub.
2. Once a day, or when you press **Analyze now**, Zenitor proposes automations from the last 24 hours.
3. Each proposal runs as a trial for one day.
4. The report describes what the automation is, how often it fired, and what it could be useful for.
5. You choose Keep, Change, or Drop.
