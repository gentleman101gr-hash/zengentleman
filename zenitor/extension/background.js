const DEFAULTS = {
  hub: "http://127.0.0.1:8765",
  token: "",
  deviceId: "zen-main",
  paused: false,
};

let lastTab = null;
let lastAt = Date.now();
let browserKind = "firefox";
let zenVersion = null;
let lastStatus = "starting";

async function settings() {
  const cfg = { ...DEFAULTS, ...(await browser.storage.local.get(DEFAULTS)) };
  if (!cfg.hub || /:(8741|8742)(\/|$)/.test(cfg.hub)) {
    cfg.hub = DEFAULTS.hub;
    await browser.storage.local.set({ hub: cfg.hub });
  }
  return cfg;
}

async function detectBrowser() {
  try {
    const info = await browser.runtime.getBrowserInfo();
    if (info.zen) {
      browserKind = "zen";
      zenVersion = info.zen.version || info.version;
    } else {
      browserKind = "firefox";
    }
  } catch {
    browserKind = "firefox";
  }
}

function hubBase(cfg) {
  return String(cfg.hub || DEFAULTS.hub).replace(/\/$/, "");
}

async function ensureToken(cfg) {
  const candidates = [hubBase(cfg), "http://127.0.0.1:8765", "http://192.168.2.3:8765"];
  for (const hub of candidates) {
    try {
      const health = await fetch(hub + "/api/health").then((res) => res.json());
      if (!health?.ok) continue;
      if (!cfg.token) {
        const local = await fetch(hub + "/api/local-token").then((res) => res.json()).catch(() => ({}));
        if (local.token) cfg = { ...cfg, token: local.token };
      }
      if (cfg.hub !== hub || cfg.token) {
        await browser.storage.local.set({ hub, token: cfg.token || "" });
      }
      return { ...cfg, hub };
    } catch {
      /* try the next PC server address */
    }
  }
  return cfg;
}

async function post(path, body) {
  let cfg = await ensureToken(await settings());
  if (!cfg.token || cfg.paused) return null;
  const res = await fetch(hubBase(cfg) + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Zenitor-Token": cfg.token },
    body: JSON.stringify({ token: cfg.token, ...body }),
  });
  if (!res.ok) throw new Error("hub " + res.status);
  return res.json();
}

async function send(type, extra = {}) {
  let cfg = await ensureToken(await settings());
  if (!cfg.token || cfg.paused) {
    lastStatus = cfg.paused ? "paused" : "pairing token missing";
    return;
  }
  const event = {
    ts: new Date().toISOString(),
    deviceId: cfg.deviceId,
    source: browserKind,
    type,
    app: browserKind,
    title: extra.title || null,
    url: extra.url || null,
    durationMs: extra.durationMs || 0,
    meta: {
      zenVersion,
      pinned: extra.pinned,
      container: extra.container,
      audible: extra.audible,
      discarded: extra.discarded,
      workspaceHint: extra.workspaceHint,
      ...extra.meta,
    },
  };
  try {
    await post("/api/events", { deviceId: cfg.deviceId, kind: browserKind, events: [event] });
    lastStatus = "connected";
  } catch (err) {
    lastStatus = "cannot reach hub: " + (err.message || err);
  }
}

async function pair() {
  let cfg = await ensureToken(await settings());
  if (!cfg.token) {
    lastStatus = "pairing token missing";
    return { ok: false, status: lastStatus };
  }
  try {
    await post("/api/pair", {
      deviceId: cfg.deviceId,
      kind: browserKind,
      name: browserKind === "zen" ? "Zen Browser" : "Firefox",
    });
    await send("heartbeat", { title: "alive" });
    lastStatus = "connected";
    return { ok: true, status: lastStatus, token: cfg.token, hub: hubBase(cfg) };
  } catch (err) {
    lastStatus = "cannot reach hub: " + (err.message || err);
    return { ok: false, status: lastStatus };
  }
}

async function snapshotTab(tab, durationMs = 0) {
  if (!tab) return;
  let container = null;
  try {
    if (tab.cookieStoreId && tab.cookieStoreId !== "firefox-default") {
      const identity = await browser.contextualIdentities.get(tab.cookieStoreId);
      container = identity?.name || tab.cookieStoreId;
    }
  } catch {
    container = tab.cookieStoreId || null;
  }
  await send(durationMs ? "url" : "focus", {
    title: tab.title,
    url: tab.url,
    durationMs,
    pinned: tab.pinned,
    container,
    audible: tab.audible,
    discarded: tab.discarded,
    workspaceHint: tab.groupId,
  });
}

async function onActive() {
  const tabs = await browser.tabs.query({ active: true, currentWindow: true });
  const tab = tabs[0];
  const now = Date.now();
  if (lastTab) await snapshotTab(lastTab, now - lastAt);
  lastTab = tab;
  lastAt = now;
  await snapshotTab(tab, 0);
}

async function pollActions() {
  const cfg = await ensureToken(await settings());
  if (!cfg.token || cfg.paused) return;
  try {
    const res = await fetch(`${hubBase(cfg)}/api/actions?deviceId=${encodeURIComponent(cfg.deviceId)}&token=${encodeURIComponent(cfg.token)}`, {
      headers: { "X-Zenitor-Token": cfg.token },
    });
    const data = await res.json();
    for (const action of data.actions || []) {
      const message = action.payload?.message || action.title;
      await browser.notifications.create({
        type: "basic",
        title: "Zenitor trial",
        message,
      });
      if (action.payload?.type === "zen-split" && action.payload.hosts) {
        await send("split", { title: "Split View trial", meta: { hosts: action.payload.hosts } });
      }
      if (action.payload?.type === "zen-compact") {
        await send("compact", { title: "Compact Mode trial", meta: { enabled: true } });
      }
      await post(`/api/actions/${action.id}/ack`, {});
    }
  } catch (err) {
    lastStatus = "cannot reach hub: " + (err.message || err);
  }
}

browser.runtime.onInstalled.addListener(async () => {
  await detectBrowser();
  await pair();
});

browser.runtime.onStartup.addListener(async () => {
  await detectBrowser();
  await pair();
});

browser.tabs.onActivated.addListener(() => onActive());
browser.tabs.onUpdated.addListener((id, change, tab) => {
  if (tab.active && (change.url || change.title || change.status === "complete")) onActive();
});
browser.windows.onFocusChanged.addListener(() => onActive());
browser.idle.onStateChanged.addListener((state) => send(state === "active" ? "active" : "idle", { title: state }));

browser.alarms.create("zenitor-tick", { periodInMinutes: 1 });
browser.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== "zenitor-tick") return;
  await send("heartbeat", { title: "alive" });
  await pollActions();
});

browser.runtime.onMessage.addListener(async (msg) => {
  if (msg?.type === "zenitor-status") {
    const cfg = await ensureToken(await settings());
    return { browserKind, zenVersion, lastStatus, ...cfg };
  }
  if (msg?.type === "zenitor-save") {
    await browser.storage.local.set(msg.settings);
    return pair();
  }
  if (msg?.type === "zenitor-connect") {
    await detectBrowser();
    return pair();
  }
  if (msg?.type === "zenitor-feature") {
    await send(msg.feature, { title: msg.title, meta: msg.meta || {} });
    return { ok: true };
  }
  return undefined;
});

detectBrowser().then(pair);
