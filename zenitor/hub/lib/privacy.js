const SECRETISH = /(password|passwd|token|secret|otp|2fa|pin\b|cvv|iban)/i;

export function sanitizeEvent(raw, settings) {
  const event = {
    id: raw.id || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    ts: raw.ts || new Date().toISOString(),
    deviceId: String(raw.deviceId || "unknown"),
    source: String(raw.source || "unknown"),
    type: String(raw.type || "heartbeat"),
    app: raw.app ? String(raw.app).slice(0, 180) : null,
    title: raw.title ? String(raw.title).slice(0, 240) : null,
    url: raw.url ? String(raw.url).slice(0, 500) : null,
    durationMs: Number.isFinite(raw.durationMs) ? Math.max(0, raw.durationMs) : 0,
    meta: raw.meta && typeof raw.meta === "object" ? raw.meta : {},
  };

  if (settings?.excludeApps?.some((name) => event.app && event.app.toLowerCase() === name.toLowerCase())) {
    return null;
  }

  if (event.url) {
    try {
      const parsed = new URL(event.url);
      if (settings?.excludeHosts?.includes(parsed.hostname)) return null;
      parsed.username = "";
      parsed.password = "";
      parsed.hash = "";
      if (SECRETISH.test(parsed.search)) parsed.search = "";
      event.url = parsed.toString();
      event.meta.host = parsed.hostname;
    } catch {
      event.url = event.url.split("?")[0];
    }
  }

  if (settings?.redactTitles) {
    event.title = event.app || event.meta.host || event.type;
  } else if (event.title && SECRETISH.test(event.title)) {
    event.title = "[redacted title]";
  }

  delete event.meta.clipboard;
  delete event.meta.keystrokes;
  delete event.meta.password;
  delete event.meta.body;
  delete event.meta.screenshot;

  return event;
}
