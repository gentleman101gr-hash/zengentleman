async function refresh() {
  const status = await browser.runtime.sendMessage({ type: "zenitor-status" });
  const label = status.browserKind === "zen" ? `Zen ${status.zenVersion || ""}`.trim() : "Firefox";
  document.getElementById("status").textContent =
    `${label} · ${status.lastStatus || "starting"} · ${status.hub}` +
    (status.token ? "" : " · token missing");
}
document.getElementById("connect").onclick = async () => {
  document.getElementById("status").textContent = "Connecting…";
  await browser.runtime.sendMessage({ type: "zenitor-connect" });
  await refresh();
};
document.getElementById("sidebar").onclick = () => browser.sidebarAction.open();
document.getElementById("options").onclick = () => browser.runtime.openOptionsPage();
refresh();
