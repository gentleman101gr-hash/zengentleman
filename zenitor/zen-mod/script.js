// Optional Zen mod script. Official Zen Mods load chrome.css; this file is for
// sideload / Sine users who want workspace, Glance, Split View, and Compact Mode
// signals forwarded to the Zenitor extension when it is installed.
(function zenitorMod() {
  const mark = (feature, title) => {
    try {
      window.postMessage({ source: "zenitor-mod", feature, title }, "*");
    } catch {
      /* ignore */
    }
  };

  const watch = () => {
    const root = document.documentElement;
    if (root.getAttribute("zen-compact-mode") === "true") mark("compact", "Compact Mode");
    if (document.querySelector("[zen-split='true'], .zen-split-view")) mark("split", "Split View");
    if (document.querySelector("[zen-glance-tab], #zen-glance-background")) mark("glance", "Glance");
  };

  const observer = new MutationObserver(watch);
  observer.observe(document.documentElement, { attributes: true, childList: true, subtree: true });
  watch();
})();
