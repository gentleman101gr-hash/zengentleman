import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const DATA_DIR = process.env.ZENITOR_DATA || path.resolve(process.cwd(), "data");

function ensureDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function file(name) {
  return path.join(DATA_DIR, name);
}

function readJson(name, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file(name), "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(name, value) {
  ensureDir();
  const tmp = file(`${name}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file(name));
}

export function dataDir() {
  ensureDir();
  return DATA_DIR;
}

export function loadState() {
  ensureDir();
  const state = readJson("state.json", null);
  if (state) return state;
  const fresh = {
    token: crypto.randomBytes(16).toString("hex"),
    paused: false,
    createdAt: new Date().toISOString(),
    lastAnalyzeAt: null,
    sampleMode: false,
    devices: {},
    settings: {
      analyzeHourLocal: 21,
      trialHours: 24,
      idleSeconds: 90,
      redactTitles: false,
      excludeApps: ["LockApp.exe", "LogonUI.exe"],
      excludeHosts: [],
    },
  };
  writeJson("state.json", fresh);
  return fresh;
}

export function saveState(state) {
  writeJson("state.json", state);
}

export function loadEvents() {
  return readJson("events.json", []);
}

export function saveEvents(events) {
  writeJson("events.json", events);
}

export function appendEvents(incoming) {
  const events = loadEvents();
  for (const event of incoming) events.push(event);
  if (events.length > 200000) events.splice(0, events.length - 200000);
  saveEvents(events);
  return events.length;
}

export function loadAutomations() {
  return readJson("automations.json", []);
}

export function saveAutomations(automations) {
  writeJson("automations.json", automations);
}

export function loadActions() {
  return readJson("actions.json", []);
}

export function saveActions(actions) {
  writeJson("actions.json", actions);
}

export function loadReports() {
  return readJson("reports.json", []);
}

export function saveReports(reports) {
  writeJson("reports.json", reports);
}

export function resetAll() {
  for (const name of ["events.json", "automations.json", "actions.json", "reports.json"]) {
    try {
      fs.unlinkSync(file(name));
    } catch {
      /* missing is fine */
    }
  }
  const state = loadState();
  state.devices = {};
  state.lastAnalyzeAt = null;
  state.sampleMode = false;
  state.paused = false;
  saveState(state);
}
