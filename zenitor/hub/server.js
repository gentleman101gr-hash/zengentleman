import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  appendEvents,
  loadActions,
  loadAutomations,
  loadEvents,
  loadReports,
  loadState,
  resetAll,
  saveActions,
  saveAutomations,
  saveEvents,
  saveState,
} from "./lib/store.js";
import { sanitizeEvent } from "./lib/privacy.js";
import { summarize } from "./lib/analyze.js";
import { decideAutomation, runDailyAnalysis, tickTrials } from "./lib/engine.js";
import { buildSampleEvents, sampleDevices } from "./lib/sample.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(__dirname, "public");
const PORT = Number(process.env.ZENITOR_PORT || 8741);
const HOST = process.env.ZENITOR_HOST || "0.0.0.0";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
};

function send(res, status, body, headers = {}) {
  const payload = typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": typeof body === "object" && !Buffer.isBuffer(body) ? "application/json; charset=utf-8" : "text/plain; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, X-Zenitor-Token",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    ...headers,
  });
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function tokenOf(req, body = {}) {
  return req.headers["x-zenitor-token"] || body.token || "";
}

function authed(req, body, state) {
  return tokenOf(req, body) === state.token;
}

function serveStatic(req, res) {
  const url = new URL(req.url, "http://localhost");
  let rel = url.pathname === "/" ? "/index.html" : url.pathname;
  rel = path.normalize(rel).replace(/^(\.\.[/\\])+/, "");
  const file = path.join(PUBLIC, rel);
  if (!file.startsWith(PUBLIC)) return send(res, 403, { error: "forbidden" });
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(res, 404, { error: "not found" });
  const ext = path.extname(file);
  send(res, 200, fs.readFileSync(file), { "Content-Type": MIME[ext] || "application/octet-stream" });
}

function lanUrls() {
  const urls = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const item of list || []) {
      if (item.family === "IPv4" && !item.internal) urls.push(`http://${item.address}:${PORT}`);
    }
  }
  return urls;
}

function hubLocation() {
  const urls = lanUrls();
  const cloudOnly = urls.length > 0 && urls.every((url) => /:\/\/(172\.(1[6-9]|2\d|3[0-1])\.|10\.|192\.168\.)/.test(url) === false || url.includes("172.30.") || url.includes("172.17."));
  return {
    platform: process.platform,
    cloudHub: process.platform !== "win32",
    lanUrls: urls,
    cloudOnly,
  };
}

function phoneHubUrls(state) {
  const urls = state.phoneHubUrls || [];
  if (process.platform === "win32") return urls;
  return urls.map((url) => String(url).replace(/:8741\b/, ":8742"));
}

function dashboardState() {
  const state = loadState();
  const events = loadEvents();
  const automations = loadAutomations();
  const reports = loadReports();
  const actions = loadActions();
  const summary = summarize(events, { sinceMs: Date.now() - 24 * 60 * 60 * 1000 });
  return {
    paused: state.paused,
    sampleMode: state.sampleMode,
    token: state.token,
    lastAnalyzeAt: state.lastAnalyzeAt,
    lanUrls: lanUrls(),
    hubLocation: hubLocation(),
    phoneHubUrls: phoneHubUrls(state),
    settings: state.settings,
    devices: state.devices,
    summary,
    automations,
    reports: reports.slice(-40).reverse(),
    recentEvents: events.slice(-80).reverse(),
    pendingActions: actions.filter((a) => !a.acked).slice(-40),
    eventCount: events.length,
  };
}

async function onRequest(req, res) {
  try {
    if (req.method === "OPTIONS") return send(res, 204, "");
    const url = new URL(req.url, "http://localhost");

    if (url.pathname === "/api/health") {
      return send(res, 200, { ok: true, name: "zenitor", paused: loadState().paused });
    }

    const download = url.pathname.match(/^\/download\/(Zenitor\.zip|Zenitor\.exe|zenitor-android\.apk|zenitor-zen\.xpi)$/);
    if (download && (req.method === "GET" || req.method === "HEAD")) {
      const file = path.join(__dirname, "..", "dist", download[1]);
      if (!fs.existsSync(file)) return send(res, 404, { error: "file missing" });
      const bytes = fs.readFileSync(file);
      res.writeHead(200, {
        "Content-Type": "application/octet-stream",
        "Content-Length": bytes.length,
        "Content-Disposition": `attachment; filename="${download[1]}"`,
        "Access-Control-Allow-Origin": "*",
      });
      return res.end(req.method === "HEAD" ? undefined : bytes);
    }

    if (url.pathname === "/api/local-token" && req.method === "GET") {
      const ip = req.socket.remoteAddress || "";
      if (ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1") {
        return send(res, 200, { token: loadState().token });
      }
      return send(res, 403, { error: "local only" });
    }

    if (url.pathname.startsWith("/api/")) {
      const state = loadState();
      const body = req.method === "POST" ? await readBody(req) : {};

      if (url.pathname === "/api/state" && req.method === "GET") {
        if (!authed(req, body, state) && url.searchParams.get("token") !== state.token) {
          return send(res, 401, { error: "token required" });
        }
        return send(res, 200, dashboardState());
      }

      if (!authed(req, body, state) && url.searchParams.get("token") !== state.token) {
        return send(res, 401, { error: "token required" });
      }

      if (url.pathname === "/api/pair" && req.method === "POST") {
        state.devices[body.deviceId] = {
          kind: body.kind,
          name: body.name || body.deviceId,
          lastSeen: new Date().toISOString(),
          lanIps: Array.isArray(body.lanIps) ? body.lanIps : state.devices[body.deviceId]?.lanIps,
        };
        if (body.kind === "windows" && Array.isArray(body.lanIps) && body.lanIps.length) {
          const phonePort = process.platform === "win32" ? PORT : 8742;
          state.phoneHubUrls = body.lanIps.map((ip) => `http://${ip}:${phonePort}`);
        }
        state.sampleMode = false;
        saveState(state);
        return send(res, 200, { ok: true, device: state.devices[body.deviceId] });
      }

      if (url.pathname === "/api/events" && req.method === "POST") {
        if (state.paused) return send(res, 200, { ok: true, paused: true, accepted: 0 });
        const deviceId = body.deviceId;
        if (deviceId) {
          state.devices[deviceId] = {
            ...(state.devices[deviceId] || { kind: body.kind || "unknown", name: deviceId }),
            lastSeen: new Date().toISOString(),
          };
          saveState(state);
        }
        const cleaned = (body.events || [])
          .map((event) => sanitizeEvent({ ...event, deviceId: event.deviceId || deviceId, source: event.source || body.kind }, state.settings))
          .filter(Boolean);
        appendEvents(cleaned);
        return send(res, 200, { ok: true, accepted: cleaned.length });
      }

      if (url.pathname === "/api/actions" && req.method === "GET") {
        const deviceId = url.searchParams.get("deviceId");
        const actions = loadActions().filter((a) => !a.acked && (!deviceId || a.device === deviceId || a.device === "hub"));
        return send(res, 200, { actions });
      }

      const ack = url.pathname.match(/^\/api\/actions\/([^/]+)\/ack$/);
      if (ack && req.method === "POST") {
        const actions = loadActions();
        const action = actions.find((a) => a.id === ack[1]);
        if (action) action.acked = true;
        saveActions(actions);
        return send(res, 200, { ok: true });
      }

      if (url.pathname === "/api/analyze" && req.method === "POST") {
        return send(res, 200, runDailyAnalysis({ force: true }));
      }

      if (url.pathname === "/api/pause" && req.method === "POST") {
        state.paused = Boolean(body.paused);
        saveState(state);
        return send(res, 200, { paused: state.paused });
      }

      if (url.pathname === "/api/settings" && req.method === "POST") {
        state.settings = { ...state.settings, ...body.settings };
        saveState(state);
        return send(res, 200, { settings: state.settings });
      }

      const decide = url.pathname.match(/^\/api\/automations\/([^/]+)\/decide$/);
      if (decide && req.method === "POST") {
        const automation = decideAutomation(decide[1], body.decision, body.changeNote || "");
        if (!automation) return send(res, 404, { error: "not found" });
        return send(res, 200, { automation });
      }

      if (url.pathname === "/api/demo/seed" && req.method === "POST") {
        resetAll();
        const fresh = loadState();
        fresh.sampleMode = true;
        fresh.devices = sampleDevices;
        saveState(fresh);
        saveEvents(buildSampleEvents());
        const first = runDailyAnalysis({ force: true, now: new Date(Date.now() - 25 * 60 * 60 * 1000) });
        const automations = loadAutomations().map((a) => ({
          ...a,
          trialStartedAt: new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString(),
          trialEndsAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
          forceReport: true,
        }));
        saveAutomations(automations);
        const second = runDailyAnalysis({ force: true });
        return send(res, 200, { ok: true, first, second, state: dashboardState() });
      }

      if (url.pathname === "/api/demo/reset" && req.method === "POST") {
        resetAll();
        return send(res, 200, { ok: true });
      }

      return send(res, 404, { error: "unknown api" });
    }

    return serveStatic(req, res);
  } catch (err) {
    send(res, 500, { error: String(err.message || err) });
  }
}

const server = http.createServer(onRequest);
const extraServer = http.createServer(onRequest);
const EXTRA_PORT = Number(process.env.ZENITOR_EXTRA_PORT || (PORT === 8741 ? 8742 : 0));

if (process.env.ZENITOR_NO_LISTEN !== "1") {
  loadState();
  setInterval(() => {
    try {
      tickTrials();
      const state = loadState();
      const hour = new Date().getHours();
      if (hour === (state.settings.analyzeHourLocal || 21)) runDailyAnalysis();
    } catch (err) {
      console.error("tick failed", err);
    }
  }, 60_000);

  server.listen(PORT, HOST, () => {
    const state = loadState();
    console.log(`Zenitor hub http://127.0.0.1:${PORT}`);
    for (const url of lanUrls()) console.log(`Phone/tablet hub URL: ${url}`);
    console.log(`Pairing token: ${state.token}`);
  });
  if (EXTRA_PORT && EXTRA_PORT !== PORT) {
    extraServer.listen(EXTRA_PORT, HOST, () => {
      console.log(`Zenitor hub http://127.0.0.1:${EXTRA_PORT}`);
    });
  }
}

export { server, extraServer, dashboardState };
