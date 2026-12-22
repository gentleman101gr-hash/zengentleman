async function boot() {
  const status = await browser.runtime.sendMessage({ type: "zenitor-status" });
  document.getElementById("browser").textContent =
    (status.browserKind === "zen" ? `Zen ${status.zenVersion || ""}` : "Firefox") +
    " · ecosystem monitor";
  const token = encodeURIComponent(status.token || "");
  document.getElementById("hub").src = `${status.hub.replace(/\/$/, "")}/?token=${token}`;
}
document.body.addEventListener("click", async (event) => {
  const btn = event.target.closest("button[data-feature]");
  if (!btn) return;
  await browser.runtime.sendMessage({
    type: "zenitor-feature",
    feature: btn.dataset.feature,
    title: btn.textContent,
  });
});
boot();
