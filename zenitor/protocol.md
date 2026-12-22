# Zenitor event protocol

All devices talk to the Windows PC server over HTTP JSON. Use the PC Wi-Fi address, for example `http://192.168.2.3:8765`. `http://127.0.0.1:8765` is only for a browser on that same PC when it reaches the PC itself.

## Auth

Every write includes header `X-Zenitor-Token: <token>` or JSON field `token`.
The token is created on first hub start and shown in the dashboard and Windows app.

## Pair

`POST /api/pair`

```json
{
  "token": "...",
  "deviceId": "win-main",
  "kind": "windows|android-phone|android-tablet|zen|firefox|hub",
  "name": "Windows PC"
}
```

## Events

`POST /api/events`

```json
{
  "token": "...",
  "deviceId": "win-main",
  "events": [
    {
      "ts": "2026-12-22T08:01:00.000Z",
      "type": "focus",
      "app": "zen.exe",
      "title": "Inbox — Zen",
      "url": null,
      "durationMs": 0,
      "meta": {}
    }
  ]
}
```

### Event types

| type | source | meaning |
| --- | --- | --- |
| `focus` | windows, android, zen | Foreground app or tab changed |
| `idle` / `active` | windows, zen | User idle or returned |
| `lock` / `unlock` | windows | Session lock |
| `screen_on` / `screen_off` | android | Display state |
| `url` | zen | Tab URL + title + time spent |
| `workspace` | zen | Workspace switch |
| `glance` | zen | Glance opened or closed |
| `split` | zen | Split view on or off |
| `compact` | zen | Compact mode on or off |
| `heartbeat` | all | Device still alive |
| `automation` | hub, devices | Trial automation fired or was dismissed |

## Actions

Devices poll `GET /api/actions?deviceId=...` and acknowledge with `POST /api/actions/:id/ack`.

## What is never collected

Keystrokes, passwords, clipboard contents, screenshots, form fields, page body text, notification bodies, SMS, call audio, and precise GPS.
