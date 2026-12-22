async function load() {
  const status = await browser.runtime.sendMessage({ type: "zenitor-status" });
  hub.value = status.hub;
  token.value = status.token;
  deviceId.value = status.deviceId;
  paused.checked = !!status.paused;
  saved.textContent = status.lastStatus || "";
}
document.getElementById("save").onclick = async () => {
  const result = await browser.runtime.sendMessage({
    type: "zenitor-save",
    settings: {
      hub: hub.value.trim(),
      token: token.value.trim(),
      deviceId: deviceId.value.trim() || "zen-main",
      paused: paused.checked,
    },
  });
  saved.textContent = result?.status || "Saved.";
};
load();
