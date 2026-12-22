function iso(hoursAgo, minutes = 0) {
  return new Date(Date.now() - hoursAgo * 3600_000 - minutes * 60_000).toISOString();
}

export function buildSampleEvents() {
  const events = [];
  const push = (partial) => events.push({ durationMs: 0, meta: {}, ...partial });

  // Yesterday morning on Windows + Zen
  push({ ts: iso(30), deviceId: "win-main", source: "windows", type: "unlock", app: "winlogon.exe", title: "Unlock" });
  push({ ts: iso(29, 50), deviceId: "win-main", source: "windows", type: "focus", app: "zen.exe", title: "Zen Browser", durationMs: 40 * 60_000 });
  push({ ts: iso(29, 45), deviceId: "zen-main", source: "zen", type: "workspace", title: "Work", meta: { workspace: "Work" } });
  push({ ts: iso(29, 40), deviceId: "zen-main", source: "zen", type: "url", app: "zen", title: "Inbox", url: "https://mail.example.com/inbox", durationMs: 18 * 60_000, meta: { host: "mail.example.com" } });
  push({ ts: iso(29, 20), deviceId: "zen-main", source: "zen", type: "url", app: "zen", title: "Docs", url: "https://docs.example.com/plan", durationMs: 22 * 60_000, meta: { host: "docs.example.com" } });
  push({ ts: iso(29, 18), deviceId: "zen-main", source: "zen", type: "url", app: "zen", title: "Calendar", url: "https://calendar.example.com", durationMs: 8 * 60_000, meta: { host: "calendar.example.com" } });
  push({ ts: iso(28, 50), deviceId: "zen-main", source: "zen", type: "glance", title: "Glance lookup", meta: { url: "https://docs.example.com/api" } });
  push({ ts: iso(28, 40), deviceId: "zen-main", source: "zen", type: "split", title: "Split View", meta: { hosts: ["docs.example.com", "calendar.example.com"] } });
  push({ ts: iso(28), deviceId: "win-main", source: "windows", type: "focus", app: "Code.exe", title: "zenitor — Cursor", durationMs: 70 * 60_000 });
  push({ ts: iso(26, 40), deviceId: "win-main", source: "windows", type: "idle", app: "Code.exe", title: "Idle" });
  push({ ts: iso(26, 20), deviceId: "phone-main", source: "android-phone", type: "screen_on", app: "android", title: "Phone wake" });
  push({ ts: iso(26, 18), deviceId: "phone-main", source: "android-phone", type: "focus", app: "com.google.android.youtube", title: "YouTube", durationMs: 28 * 60_000 });
  push({ ts: iso(25, 40), deviceId: "tablet-main", source: "android-tablet", type: "focus", app: "org.mozilla.firefox", title: "Firefox", durationMs: 35 * 60_000 });
  push({ ts: iso(24, 50), deviceId: "zen-main", source: "zen", type: "url", app: "zen", title: "Docs", url: "https://docs.example.com/plan", durationMs: 12 * 60_000, meta: { host: "docs.example.com" } });
  push({ ts: iso(24, 38), deviceId: "zen-main", source: "zen", type: "url", app: "zen", title: "Calendar", url: "https://calendar.example.com", durationMs: 9 * 60_000, meta: { host: "calendar.example.com" } });
  push({ ts: iso(24, 10), deviceId: "zen-main", source: "zen", type: "glance", title: "Glance" });
  push({ ts: iso(23, 30), deviceId: "win-main", source: "windows", type: "focus", app: "zen.exe", title: "Zen Browser", durationMs: 55 * 60_000 });
  push({ ts: iso(22, 20), deviceId: "zen-main", source: "zen", type: "compact", title: "Compact Mode", meta: { enabled: true } });
  push({ ts: iso(22), deviceId: "zen-main", source: "zen", type: "url", app: "zen", title: "Long read", url: "https://read.example.com/essay", durationMs: 26 * 60_000, meta: { host: "read.example.com" } });
  push({ ts: iso(21), deviceId: "win-main", source: "windows", type: "focus", app: "Discord.exe", title: "Discord", durationMs: 20 * 60_000 });
  push({ ts: iso(20, 20), deviceId: "phone-main", source: "android-phone", type: "focus", app: "com.instagram.android", title: "Instagram", durationMs: 18 * 60_000 });
  push({ ts: iso(19), deviceId: "win-main", source: "windows", type: "lock", app: "LockApp.exe", title: "Locked" });

  // Last night / today
  push({ ts: iso(10), deviceId: "phone-main", source: "android-phone", type: "focus", app: "com.reddit.frontpage", title: "Reddit", durationMs: 22 * 60_000 });
  push({ ts: iso(8), deviceId: "win-main", source: "windows", type: "unlock", app: "winlogon.exe", title: "Unlock" });
  push({ ts: iso(7, 50), deviceId: "win-main", source: "windows", type: "focus", app: "zen.exe", title: "Zen Browser", durationMs: 35 * 60_000 });
  push({ ts: iso(7, 40), deviceId: "zen-main", source: "zen", type: "workspace", title: "Work", meta: { workspace: "Work" } });
  push({ ts: iso(7, 30), deviceId: "zen-main", source: "zen", type: "url", app: "zen", title: "Inbox", url: "https://mail.example.com/inbox", durationMs: 16 * 60_000, meta: { host: "mail.example.com" } });
  push({ ts: iso(7, 10), deviceId: "zen-main", source: "zen", type: "url", app: "zen", title: "Docs", url: "https://docs.example.com/plan", durationMs: 20 * 60_000, meta: { host: "docs.example.com" } });
  push({ ts: iso(6, 48), deviceId: "zen-main", source: "zen", type: "url", app: "zen", title: "Calendar", url: "https://calendar.example.com", durationMs: 7 * 60_000, meta: { host: "calendar.example.com" } });
  push({ ts: iso(6, 40), deviceId: "zen-main", source: "zen", type: "glance", title: "Glance" });
  push({ ts: iso(6, 30), deviceId: "zen-main", source: "zen", type: "glance", title: "Glance" });
  push({ ts: iso(6), deviceId: "win-main", source: "windows", type: "focus", app: "Code.exe", title: "Editor", durationMs: 80 * 60_000 });
  push({ ts: iso(4, 30), deviceId: "win-main", source: "windows", type: "idle", app: "Code.exe", title: "Idle" });
  push({ ts: iso(4, 20), deviceId: "phone-main", source: "android-phone", type: "focus", app: "com.google.android.youtube", title: "YouTube", durationMs: 16 * 60_000 });
  push({ ts: iso(3, 40), deviceId: "tablet-main", source: "android-tablet", type: "screen_on", app: "android", title: "Tablet wake" });
  push({ ts: iso(3, 30), deviceId: "tablet-main", source: "android-tablet", type: "focus", app: "com.android.chrome", title: "Chrome", durationMs: 25 * 60_000 });
  push({ ts: iso(2, 40), deviceId: "zen-main", source: "zen", type: "workspace", title: "Personal" });
  push({ ts: iso(2, 30), deviceId: "zen-main", source: "zen", type: "url", app: "zen", title: "Video", url: "https://youtube.com/watch?v=demo", durationMs: 19 * 60_000, meta: { host: "youtube.com" } });
  push({ ts: iso(2), deviceId: "win-main", source: "windows", type: "focus", app: "zen.exe", title: "Zen Browser", durationMs: 30 * 60_000 });
  push({ ts: iso(1, 20), deviceId: "zen-main", source: "zen", type: "compact", title: "Compact Mode" });
  push({ ts: iso(1), deviceId: "phone-main", source: "android-phone", type: "heartbeat", app: "zenitor", title: "alive" });
  push({ ts: iso(0, 10), deviceId: "win-main", source: "windows", type: "heartbeat", app: "zenitor", title: "alive" });

  return events;
}

export const sampleDevices = {
  "win-main": { kind: "windows", name: "Windows 11 PC", lastSeen: new Date().toISOString() },
  "phone-main": { kind: "android-phone", name: "Android phone", lastSeen: new Date().toISOString() },
  "tablet-main": { kind: "android-tablet", name: "Android tablet", lastSeen: new Date().toISOString() },
  "zen-main": { kind: "zen", name: "Zen Browser", lastSeen: new Date().toISOString() },
};
