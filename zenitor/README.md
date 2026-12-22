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

On the Zenitor dashboard, press **Download Zenitor.zip**. The same file is also at `http://127.0.0.1:8741/download/Zenitor.zip` while that dashboard is open. Unzip it and open the `Zenitor` folder. `OPEN-ME.txt` lists the install steps.

## Start the hub

```sh
cd zenitor/hub
node server.js
```

On the Windows PC, run the new `zenitor/dist/Zenitor.exe` and open `http://127.0.0.1:8742`. That EXE hosts the hub. The pairing token is shown in the Zenitor window. The phone URL looks like `http://192.168.2.3:8742`. Port 8741 is the cloud dashboard and does not accept the phone.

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

1. Install `zenitor/dist/zenitor-android.apk`, or rebuild with `./gradlew assembleDebug` in `zenitor/android`. Uninstall the old Zenitor app first if it is already installed.
2. Grant **Usage access** and allow notifications.
3. On the PC, run the new `zenitor/dist/Zenitor.exe`. It hosts the hub on port **8742**. Confirm `http://127.0.0.1:8742` opens on the PC.
4. On the phone, enter `http://192.168.2.3:8742` if that is the PC Wi-Fi address, plus the token shown in the Zenitor window.
5. Press **Test hub connection**, then **Start monitoring**.

The phone and tablet must be on the same Wi-Fi as the PC. Port 8741 on the PC is often the cloud dashboard forward, which the phone cannot use. Use the hub inside Zenitor.exe on port 8742.

## Zen Browser

1. Zen will not permanently install the unsigned XPI. Open `about:debugging` → This Zen → **Load Temporary Add-on** → choose `zenitor/extension/manifest.json`.
2. Keep the hub running. Click the Zenitor toolbar button, then **Connect to hub**. On this PC the extension can read the local pairing token automatically.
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
