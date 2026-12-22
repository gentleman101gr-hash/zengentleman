const DISTRACTION_HINTS = [
  "youtube",
  "tiktok",
  "instagram",
  "facebook",
  "twitter",
  "x.com",
  "reddit",
  "netflix",
  "twitch",
  "discord",
];

function hourOf(ts) {
  return new Date(ts).getHours();
}

function dayKey(ts) {
  return new Date(ts).toISOString().slice(0, 10);
}

function hostOf(event) {
  if (event.meta?.host) return event.meta.host;
  if (!event.url) return null;
  try {
    return new URL(event.url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function isDistraction(event) {
  const hay = `${event.app || ""} ${event.title || ""} ${event.url || ""} ${hostOf(event) || ""}`.toLowerCase();
  return DISTRACTION_HINTS.some((hint) => hay.includes(hint));
}

function add(map, key, ms) {
  if (!key) return;
  map.set(key, (map.get(key) || 0) + ms);
}

function topEntries(map, n = 8) {
  return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
}

export function summarize(events, { sinceMs = 0 } = {}) {
  const windowed = events.filter((e) => new Date(e.ts).getTime() >= sinceMs);
  const byApp = new Map();
  const byHost = new Map();
  const byDevice = new Map();
  const byHour = Array.from({ length: 24 }, () => 0);
  const firstByDay = new Map();
  const sequences = new Map();
  let distractionMs = 0;
  let focusMs = 0;
  let latePhoneMs = 0;
  let glance = 0;
  let split = 0;
  let compact = 0;
  let workspaceSwitches = 0;
  let idleEvents = 0;
  const together = new Map();
  let lastHost = null;
  let lastHostTs = 0;

  const sorted = [...windowed].sort((a, b) => new Date(a.ts) - new Date(b.ts));

  for (const event of sorted) {
    const ms = event.durationMs || 0;
    add(byDevice, event.deviceId, ms || 1000);
    if (event.app) add(byApp, event.app, ms || 1000);
    const host = hostOf(event);
    if (host) add(byHost, host, ms || 1000);
    if (ms) {
      byHour[hourOf(event.ts)] += ms;
      focusMs += ms;
    }
    if (isDistraction(event)) distractionMs += ms || 1000;
    if (event.source === "android-phone" && (hourOf(event.ts) >= 23 || hourOf(event.ts) < 6)) {
      latePhoneMs += ms || 1000;
    }
    if (event.type === "glance") glance += 1;
    if (event.type === "split") split += 1;
    if (event.type === "compact") compact += 1;
    if (event.type === "workspace") workspaceSwitches += 1;
    if (event.type === "idle") idleEvents += 1;

    const day = dayKey(event.ts);
    if (!firstByDay.has(day) && (event.type === "focus" || event.type === "url" || event.type === "unlock")) {
      firstByDay.set(day, event);
    }

    if (host) {
      if (lastHost && host !== lastHost && new Date(event.ts) - lastHostTs < 15 * 60 * 1000) {
        const pair = [lastHost, host].sort().join(" + ");
        together.set(pair, (together.get(pair) || 0) + 1);
        const seq = `${lastHost} → ${host}`;
        sequences.set(seq, (sequences.get(seq) || 0) + 1);
      }
      lastHost = host;
      lastHostTs = new Date(event.ts).getTime();
    }
  }

  const peakHour = byHour.indexOf(Math.max(...byHour));
  return {
    eventCount: windowed.length,
    focusMs,
    distractionMs,
    latePhoneMs,
    glance,
    split,
    compact,
    workspaceSwitches,
    idleEvents,
    peakHour,
    topApps: topEntries(byApp),
    topHosts: topEntries(byHost),
    devices: topEntries(byDevice),
    firstByDay: [...firstByDay.entries()],
    together: topEntries(together, 6),
    sequences: topEntries(sequences, 6),
    byHour,
  };
}

function uid(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 8)}`;
}

export function proposeAutomations(summary, existing = []) {
  const taken = new Set(existing.filter((a) => a.status !== "dropped").map((a) => a.kind));
  const proposals = [];
  const now = new Date();

  const push = (item) => {
    if (taken.has(item.kind)) return;
    taken.add(item.kind);
    proposals.push({
      id: uid("auto"),
      status: "trial",
      createdAt: now.toISOString(),
      trialStartedAt: now.toISOString(),
      trialEndsAt: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
      trialLog: [],
      report: null,
      decision: null,
      ...item,
    });
  };

  const topApp = summary.topApps[0];
  if (topApp && topApp[1] >= 20 * 60 * 1000) {
    const first = summary.firstByDay[0]?.[1];
    push({
      kind: "morning-open",
      title: `Open ${topApp[0]} when your day starts`,
      description: `You spent the most time in ${topApp[0]}. A morning launch can put that work in front of you without hunting for it.`,
      usefulness: "Cuts the start-of-day search for the app you already live in.",
      trigger: { type: "first-active", app: first?.app || topApp[0] },
      action: { type: "launch", target: topApp[0], device: "windows" },
      devices: ["windows"],
    });
  }

  if (summary.distractionMs >= 25 * 60 * 1000) {
    push({
      kind: "distraction-nudge",
      title: "Nudge after 25 minutes on distracting sites or apps",
      description: "Distracting apps and sites took a noticeable slice of the day. A quiet nudge after 25 minutes gives you a chance to return to the task.",
      usefulness: "Protects focus without blocking the apps outright.",
      trigger: { type: "distraction-streak", minutes: 25 },
      action: { type: "notify", message: "25 minutes on a distracting app. Stay, or switch back?" },
      devices: ["windows", "android-phone", "android-tablet", "zen"],
    });
  }

  if (summary.focusMs >= 50 * 60 * 1000) {
    push({
      kind: "break-reminder",
      title: "Break reminder after 50 minutes of continuous use",
      description: "Long unbroken stretches showed up in the activity log. A 50-minute reminder is a simple way to stand up before fatigue sets in.",
      usefulness: "Keeps long sessions from turning into a foggy afternoon.",
      trigger: { type: "continuous-use", minutes: 50 },
      action: { type: "notify", message: "50 minutes in. A short break will help." },
      devices: ["windows", "zen"],
    });
  }

  if (summary.latePhoneMs >= 15 * 60 * 1000) {
    push({
      kind: "late-phone",
      title: "Wind-down reminder when the phone stays active late",
      description: "The phone was active after 23:00. A wind-down notice can mark the end of the day.",
      usefulness: "Makes late scrolling visible at the moment it happens.",
      trigger: { type: "late-phone", afterHour: 23 },
      action: { type: "notify", message: "It's late. Want to put the phone down?" },
      devices: ["android-phone", "android-tablet"],
    });
  }

  const pair = summary.together[0];
  if (pair && pair[1] >= 3) {
    const [a, b] = pair[0].split(" + ");
    push({
      kind: "split-pair",
      title: `Open ${a} and ${b} in Zen Split View`,
      description: `These two sites showed up together ${pair[1]} times. Split View keeps both visible instead of flipping tabs.`,
      usefulness: "Matches a pairing you already do by hand.",
      trigger: { type: "host-pair", hosts: [a, b] },
      action: { type: "zen-split", hosts: [a, b] },
      devices: ["zen"],
    });
  }

  if (summary.glance >= 4) {
    push({
      kind: "glance-habit",
      title: "Keep Glance ready for short lookups",
      description: `Glance opened ${summary.glance} times. Short lookups are already a habit; pinning Glance to Alt+click keeps that path cheap.`,
      usefulness: "Uses a Zen feature you already reach for.",
      trigger: { type: "glance-count", min: 4 },
      action: { type: "zen-pref", pref: "zen.glance.enabled", value: true },
      devices: ["zen"],
    });
  }

  if (summary.compact >= 2 || (summary.topHosts[0] && /read|docs|news|medium|substack/.test(summary.topHosts[0][0]))) {
    push({
      kind: "compact-read",
      title: "Turn on Compact Mode for long reading",
      description: "Reading-style pages or Compact Mode already appeared. Auto-compacting during long reads gives the page the window.",
      usefulness: "Uses Zen Compact Mode for the sessions that benefit from less chrome.",
      trigger: { type: "long-read", minutes: 8 },
      action: { type: "zen-compact", value: true },
      devices: ["zen"],
    });
  }

  if (summary.workspaceSwitches >= 4) {
    push({
      kind: "workspace-restore",
      title: "Restore the workspace you start in most mornings",
      description: `You switched workspaces ${summary.workspaceSwitches} times. Opening the usual first workspace removes a repeated click.`,
      usefulness: "Puts Zen back into the space the day usually starts in.",
      trigger: { type: "first-zen-open" },
      action: { type: "zen-workspace", which: "most-used-morning" },
      devices: ["zen"],
    });
  }

  const devices = summary.devices.map((d) => d[0]);
  if (devices.some((d) => d.includes("android") || d.includes("phone") || d.includes("tablet")) && devices.some((d) => d.includes("win"))) {
    push({
      kind: "cross-device",
      title: "Tell the PC when the phone becomes the active device",
      description: "Both the PC and a phone or tablet were active. A small PC notice when the phone takes over helps you see context switches.",
      usefulness: "Connects the Windows monitor with the Android monitors.",
      trigger: { type: "device-handoff" },
      action: { type: "notify", message: "Phone is active. PC can idle." },
      devices: ["windows", "android-phone", "android-tablet"],
    });
  }

  if (summary.idleEvents >= 3) {
    push({
      kind: "idle-lock-hint",
      title: "Suggest locking the PC after a long idle",
      description: "Idle stretches appeared several times. A lock reminder after idle keeps the session from sitting open.",
      usefulness: "A light security habit tied to how you actually leave the machine.",
      trigger: { type: "idle", minutes: 10 },
      action: { type: "notify", message: "PC has been idle. Lock it?" },
      devices: ["windows"],
    });
  }

  if (proposals.length === 0) {
    push({
      kind: "daily-digest",
      title: "Evening digest of where the day went",
      description: "Not enough strong patterns yet. A daily digest still shows apps, sites, and devices so the next proposals have a baseline.",
      usefulness: "Gives you a readable picture while the monitors collect a fuller day.",
      trigger: { type: "daily", hour: 21 },
      action: { type: "notify", message: "Zenitor evening digest is ready." },
      devices: ["hub"],
    });
  }

  return proposals;
}

export function evaluateTrial(automation, events, now = new Date()) {
  const start = new Date(automation.trialStartedAt).getTime();
  const end = Math.min(now.getTime(), new Date(automation.trialEndsAt).getTime());
  const windowed = events.filter((e) => {
    const t = new Date(e.ts).getTime();
    return t >= start && t <= end;
  });
  const summary = summarize(windowed);
  let fires = automation.trialLog?.length || 0;
  const notes = [];

  if (automation.kind === "distraction-nudge") {
    fires = Math.max(fires, Math.floor(summary.distractionMs / (25 * 60 * 1000)));
    notes.push(`Distracting time during the trial: ${Math.round(summary.distractionMs / 60000)} min.`);
  } else if (automation.kind === "break-reminder") {
    fires = Math.max(fires, Math.floor(summary.focusMs / (50 * 60 * 1000)));
    notes.push(`Active time during the trial: ${Math.round(summary.focusMs / 60000)} min.`);
  } else if (automation.kind === "late-phone") {
    fires = Math.max(fires, summary.latePhoneMs > 0 ? 1 : 0);
    notes.push(`Late phone/tablet time: ${Math.round(summary.latePhoneMs / 60000)} min.`);
  } else if (automation.kind === "split-pair") {
    fires = Math.max(fires, summary.together[0]?.[1] || 0);
    notes.push(`Top paired sites: ${summary.together[0]?.[0] || "none"}.`);
  } else if (automation.kind === "morning-open") {
    fires = Math.max(fires, summary.firstByDay.length);
    notes.push(`Days with a clear first app: ${summary.firstByDay.length}.`);
  } else if (automation.kind === "glance-habit") {
    fires = Math.max(fires, summary.glance);
    notes.push(`Glance opened ${summary.glance} times during the trial.`);
  } else if (automation.kind === "compact-read") {
    fires = Math.max(fires, summary.compact);
    notes.push(`Compact Mode appeared ${summary.compact} times during the trial.`);
  } else if (automation.kind === "cross-device") {
    fires = Math.max(fires, summary.devices.length > 1 ? 2 : 0);
    notes.push(`Devices active during the trial: ${summary.devices.map((d) => d[0]).join(", ") || "none"}.`);
  } else {
    fires = Math.max(fires, Math.min(6, Math.ceil(summary.eventCount / 40)));
    notes.push(`Events observed during the trial: ${summary.eventCount}.`);
  }

  const usefulnessScore = Math.max(1, Math.min(10, fires + (summary.eventCount > 20 ? 3 : 1)));
  return {
    generatedAt: now.toISOString(),
    fires,
    eventCount: summary.eventCount,
    usefulnessScore,
    summary: notes.join(" "),
    details: {
      topApps: summary.topApps.slice(0, 5),
      topHosts: summary.topHosts.slice(0, 5),
      devices: summary.devices,
      peakHour: summary.peakHour,
    },
    recommendation:
      usefulnessScore >= 6
        ? "This fired often enough to be worth keeping if the notices felt helpful."
        : "This barely fired. Change the trigger, or drop it.",
  };
}

export function dueForReport(automation, now = new Date()) {
  return automation.status === "trial" && new Date(automation.trialEndsAt) <= now;
}
