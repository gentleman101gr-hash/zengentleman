const tokenInput = document.getElementById("token");
const statsEl = document.getElementById("stats");
const devicesEl = document.getElementById("devices");
const automationsEl = document.getElementById("automations");
const reportsEl = document.getElementById("reports");
const eventsEl = document.getElementById("events");
const topsEl = document.getElementById("tops");
const modePill = document.getElementById("mode-pill");
const pauseBtn = document.getElementById("pause-btn");

const saved = localStorage.getItem("zenitor-token") || new URLSearchParams(location.search).get("token") || "";
tokenInput.value = saved;

function token() {
  return tokenInput.value.trim();
}

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", "X-Zenitor-Token": token(), ...(options.headers || {}) };
  const res = await fetch(path, { ...options, headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}

function minutes(ms) {
  return `${Math.round((ms || 0) / 60000)} min`;
}

function renderBars(title, rows) {
  if (!rows?.length) return `<p class="muted">${title}: none yet</p>`;
  const max = rows[0][1] || 1;
  return `<h3>${title}</h3>` + rows.map(([name, value]) => `
    <div>${name} · ${minutes(value)}</div>
    <div class="bar"><span style="width:${Math.max(6, (value / max) * 100)}%"></span></div>
  `).join("");
}

function render(state) {
  modePill.textContent = state.paused ? "paused" : state.sampleMode ? "sample data" : "live";
  const lanHint = document.getElementById("lan-hint");
  if (lanHint) {
    if (state.hubLocation?.cloudHub) {
      const pcUrls = state.phoneHubUrls?.length ? state.phoneHubUrls.join("  or  ") : "the Windows PC Wi-Fi IPv4 from ipconfig, usually 192.168.2.x";
      lanHint.textContent = `This dashboard is not the hub your phone can reach. Start zenitor\\start-hub.bat on the Windows PC, then on the phone use ${pcUrls} with port 8742. Port 8741 on the PC is the cloud dashboard and does not accept the phone.`;
    } else {
      lanHint.textContent = state.lanUrls?.length
        ? `Phone/tablet hub URL: ${state.lanUrls.join("  or  ")}. Allow port 8741 in Windows Firewall. Zen on this PC can use http://127.0.0.1:8741.`
        : "Phone and tablet must use the PC Wi-Fi address, not 127.0.0.1.";
    }
  }
  pauseBtn.textContent = state.paused ? "Resume" : "Pause";
  statsEl.innerHTML = [
    ["Events", state.eventCount],
    ["Focus", minutes(state.summary.focusMs)],
    ["Distracting", minutes(state.summary.distractionMs)],
    ["Peak hour", `${state.summary.peakHour}:00`],
    ["Trials", state.automations.filter((a) => a.status === "trial").length],
    ["Awaiting you", state.automations.filter((a) => a.status === "reported").length],
  ].map(([label, value]) => `<article class="stat"><span>${label}</span><b>${value}</b></article>`).join("");

  const devices = Object.entries(state.devices || {});
  devicesEl.innerHTML = devices.length
    ? devices.map(([id, d]) => `<article class="device"><strong>${d.name || id}</strong><div class="muted">${d.kind} · last seen ${d.lastSeen || "never"}</div></article>`).join("")
    : `<p class="muted">No devices paired yet. Install the Windows monitor, Android app, or Zen extension.</p>`;

  automationsEl.innerHTML = state.automations.length
    ? state.automations.map((a) => `
      <article class="card">
        <h3>${a.title}</h3>
        <p>${a.description}</p>
        <p class="muted">${a.usefulness}</p>
        <div class="meta">
          <span class="chip ${a.status}">${a.status}</span>
          ${(a.devices || []).map((d) => `<span class="chip">${d}</span>`).join("")}
        </div>
        ${a.report ? `<p>${a.report.summary} Score ${a.report.usefulnessScore}/10. ${a.report.recommendation}</p>` : `<p class="muted">Trial ends ${a.trialEndsAt}</p>`}
        ${a.status === "reported" || a.status === "trial" ? `
          <div class="row">
            <button data-id="${a.id}" data-decision="keep">Keep</button>
            <button class="ghost" data-id="${a.id}" data-decision="change">Change</button>
            <button class="ghost" data-id="${a.id}" data-decision="drop">Drop</button>
          </div>` : ""}
      </article>
    `).join("")
    : `<p class="muted">No automations yet. After a day of monitoring, Zenitor proposes trials here.</p>`;

  reportsEl.innerHTML = state.reports.length
    ? state.reports.map((r) => `
      <article class="card">
        <h3>${r.title}</h3>
        <p>${r.description}</p>
        <p>${r.summary}</p>
        <p class="muted">${r.usefulness}</p>
        <p>${r.recommendation}</p>
      </article>
    `).join("")
    : `<p class="muted">Reports appear after each one-day trial.</p>`;

  topsEl.innerHTML = renderBars("Apps", state.summary.topApps) + renderBars("Sites", state.summary.topHosts);
  eventsEl.innerHTML = (state.recentEvents || []).map((e) =>
    `<li>${new Date(e.ts).toLocaleString()} · ${e.source} · ${e.type} · ${e.app || ""} ${e.title || e.url || ""}</li>`
  ).join("") || "<li>No events yet.</li>";
}

async function refresh() {
  if (!token()) return;
  const state = await api("/api/state");
  render(state);
}

document.getElementById("save-token").onclick = async () => {
  localStorage.setItem("zenitor-token", token());
  await refresh();
};

document.getElementById("seed-btn").onclick = async () => {
  if (!token()) {
    const health = await fetch("/api/health").then((r) => r.json());
    alert("Paste the pairing token from the hub console first.");
    return health;
  }
  const result = await api("/api/demo/seed", { method: "POST", body: "{}" });
  render(result.state);
};

document.getElementById("analyze-btn").onclick = async () => {
  await api("/api/analyze", { method: "POST", body: "{}" });
  await refresh();
};

pauseBtn.onclick = async () => {
  const state = await api("/api/state");
  await api("/api/pause", { method: "POST", body: JSON.stringify({ paused: !state.paused }) });
  await refresh();
};

document.body.addEventListener("click", async (event) => {
  const btn = event.target.closest("button[data-decision]");
  if (!btn) return;
  let changeNote = "";
  if (btn.dataset.decision === "change") {
    changeNote = prompt("What should change?") || "";
  }
  await api(`/api/automations/${btn.dataset.id}/decide`, {
    method: "POST",
    body: JSON.stringify({ decision: btn.dataset.decision, changeNote }),
  });
  await refresh();
});

async function boot() {
  if (!token()) {
    try {
      const local = await fetch("/api/local-token").then((r) => r.json());
      if (local.token) {
        tokenInput.value = local.token;
        localStorage.setItem("zenitor-token", local.token);
      }
    } catch {
      /* phone or remote browser still needs the token pasted */
    }
  }
  if (token()) await refresh();
}

boot().catch((err) => {
  modePill.textContent = err.message;
});
