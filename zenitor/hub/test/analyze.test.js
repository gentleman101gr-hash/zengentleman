import test from "node:test";
import assert from "node:assert/strict";
import { proposeAutomations, summarize } from "../lib/analyze.js";
import { sanitizeEvent } from "../lib/privacy.js";
import { buildSampleEvents } from "../lib/sample.js";

test("sample day produces patterns and proposals", () => {
  const events = buildSampleEvents();
  const summary = summarize(events);
  assert.ok(summary.eventCount > 20);
  assert.ok(summary.topApps.length > 0);
  assert.ok(summary.distractionMs > 0);
  const proposals = proposeAutomations(summary, []);
  assert.ok(proposals.length >= 3);
  assert.ok(proposals.every((p) => p.status === "trial"));
});

test("sanitize strips secrets from urls and titles", () => {
  const cleaned = sanitizeEvent(
    {
      type: "url",
      url: "https://user:pass@example.com/login?token=abc",
      title: "Enter password",
      meta: { clipboard: "nope", host: "example.com" },
    },
    { excludeApps: [], excludeHosts: [], redactTitles: false }
  );
  assert.equal(cleaned.url.includes("pass"), false);
  assert.equal(cleaned.title, "[redacted title]");
  assert.equal(cleaned.meta.clipboard, undefined);
});
