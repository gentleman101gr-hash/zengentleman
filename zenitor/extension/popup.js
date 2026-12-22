async function refresh() {
  const status = await browser.runtime.sendMessage({ type: "zenitor-status" });
  const label = status.browserKind === "zen" ? `Zen ${status.zenVersion || ""}`.trim() : "Firefox";
  document.getElementById("status").textContent = `${label} · ${status.paused ? "paused" : "monitoring"} · ${status.hub}`;
}
document.getElementById("sidebar").onclick = () => browser.sidebarAction.open();
document.getElementById("options").onclick = () => browser.runtime.openOptionsPage();
refresh();
