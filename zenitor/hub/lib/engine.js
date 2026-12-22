import { loadActions, loadAutomations, loadEvents, loadReports, saveActions, saveAutomations, saveReports, loadState, saveState } from "./store.js";
import { dueForReport, evaluateTrial, proposeAutomations, summarize } from "./analyze.js";

export function runDailyAnalysis({ force = false, now = new Date() } = {}) {
  const state = loadState();
  const events = loadEvents();
  const automations = loadAutomations();
  const reports = loadReports();

  if (!force && state.lastAnalyzeAt) {
    const last = new Date(state.lastAnalyzeAt);
    if (now - last < 20 * 60 * 60 * 1000) {
      return { skipped: true, reason: "already analyzed today", automations, reports };
    }
  }

  const sinceMs = now.getTime() - 24 * 60 * 60 * 1000;
  const summary = summarize(events, { sinceMs });
  const proposals = proposeAutomations(summary, automations);
  const next = [...automations, ...proposals];

  for (const automation of next) {
    if (dueForReport(automation, now) || (force && automation.status === "trial" && automation.forceReport)) {
      const report = evaluateTrial(automation, events, now);
      automation.status = "reported";
      automation.report = report;
      reports.push({
        id: `report-${automation.id}`,
        automationId: automation.id,
        title: automation.title,
        description: automation.description,
        usefulness: automation.usefulness,
        ...report,
      });
    }
  }

  saveAutomations(next);
  saveReports(reports);
  state.lastAnalyzeAt = now.toISOString();
  saveState(state);
  return { skipped: false, summary, proposals, automations: next, reports };
}

export function closeDueTrials(now = new Date()) {
  const events = loadEvents();
  const automations = loadAutomations();
  const reports = loadReports();
  let changed = false;
  for (const automation of automations) {
    if (!dueForReport(automation, now)) continue;
    const report = evaluateTrial(automation, events, now);
    automation.status = "reported";
    automation.report = report;
    reports.push({
      id: `report-${automation.id}`,
      automationId: automation.id,
      title: automation.title,
      description: automation.description,
      usefulness: automation.usefulness,
      ...report,
    });
    changed = true;
  }
  if (changed) {
    saveAutomations(automations);
    saveReports(reports);
  }
  return automations;
}

export function decideAutomation(id, decision, changeNote = "") {
  const automations = loadAutomations();
  const automation = automations.find((a) => a.id === id);
  if (!automation) return null;
  if (decision === "keep") automation.status = "kept";
  else if (decision === "drop") automation.status = "dropped";
  else if (decision === "change") {
    automation.status = "changed";
    automation.changeNote = changeNote;
  }
  automation.decision = { decision, changeNote, at: new Date().toISOString() };
  saveAutomations(automations);
  return automation;
}

export function tickTrials(now = new Date()) {
  const state = loadState();
  if (state.paused) return [];
  const events = loadEvents();
  const automations = loadAutomations();
  const actions = loadActions();
  const recent = events.filter((e) => now - new Date(e.ts) < 2 * 60 * 1000);
  const created = [];

  for (const automation of automations) {
    if (automation.status !== "trial" && automation.status !== "kept") continue;
    const lastFire = automation.trialLog?.at(-1)?.at;
    if (lastFire && now - new Date(lastFire) < 10 * 60 * 1000) continue;

    let shouldFire = false;
    if (automation.kind === "distraction-nudge") {
      shouldFire = recent.some((e) => /youtube|reddit|tiktok|instagram|netflix/i.test(`${e.app} ${e.url} ${e.title}`));
    } else if (automation.kind === "break-reminder") {
      shouldFire = recent.some((e) => e.type === "focus" || e.type === "url");
    } else if (automation.kind === "late-phone") {
      const hour = now.getHours();
      shouldFire = (hour >= 23 || hour < 6) && recent.some((e) => String(e.source).startsWith("android"));
    } else if (automation.kind === "daily-digest") {
      shouldFire = now.getHours() === (state.settings.analyzeHourLocal || 21) && now.getMinutes() < 2;
    } else if (automation.kind === "morning-open") {
      shouldFire = now.getHours() >= 7 && now.getHours() <= 10 && recent.some((e) => e.type === "unlock" || e.type === "active");
    } else if (automation.kind === "idle-lock-hint") {
      shouldFire = recent.some((e) => e.type === "idle");
    } else if (automation.kind === "cross-device") {
      const phone = recent.some((e) => String(e.source).startsWith("android") && e.type === "focus");
      const pcIdle = recent.some((e) => e.source === "windows" && (e.type === "idle" || e.type === "lock"));
      shouldFire = phone && pcIdle;
    } else if (automation.kind === "split-pair") {
      shouldFire = recent.some((e) => e.source === "zen" && e.type === "url");
    }

    if (!shouldFire) continue;
    const log = { at: now.toISOString(), reason: automation.kind };
    automation.trialLog = [...(automation.trialLog || []), log];
    for (const device of automation.devices || ["hub"]) {
      const action = {
        id: `act-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 6)}`,
        automationId: automation.id,
        device,
        payload: automation.action,
        title: automation.title,
        createdAt: now.toISOString(),
        acked: false,
      };
      actions.push(action);
      created.push(action);
    }
  }

  saveAutomations(automations);
  saveActions(actions.slice(-2000));
  closeDueTrials(now);
  return created;
}
