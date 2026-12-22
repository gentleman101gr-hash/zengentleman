# Zenitor Zen mod

This mod adds a small Zenitor badge to Zen Browser and tints Glance, Split View, and workspace chrome so the monitor is visible while you browse.

## Sideload

1. Open `about:support` and open the profile folder.
2. Copy this folder into the Zen mods location used by your Zen version, or install through a local mods workflow.
3. Enable **Zenitor** in `about:preferences#zen` → Mods.
4. Optional: turn the badge off in the mod settings.

The official Mods store expects public URLs in `theme.json`. Until this branch is on `main`, sideload `chrome.css` and `preferences.json` locally.

`script.js` is optional. It watches Compact Mode, Glance, and Split View for users who also run a chrome script loader.
