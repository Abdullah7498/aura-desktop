# GNOME Shell 51.1 compatibility evidence

Target: Fedora 45, GNOME Shell 51.1, GJS 1.90.2, Wayland. The Cloud host has no `gnome-shell` or `gjs` binary. Static source checks cannot prove runtime signal signatures, introspection types, rendering or extension coexistence.

The cached upstream GNOME Shell 51.1 source is at commit `33da06854e229c256afd5872fedd83c28cbfa176`. Checked interfaces include `js/extensions/extension.js` and `prefs.js` (extension base and preferences entry point), `js/ui/layout.js` (`addChrome`/`removeChrome`), `js/ui/panel.js` (`addToStatusArea` and native quick settings), `js/ui/screenShield.js` (`locked` and `locked-changed`), `js/ui/remoteSearch.js` (provider loading and async result methods), `js/ui/appDisplay.js` (`Shell.AppSystem.search` usage), `js/ui/screenshot.js` (`showScreenRecordingUI`), `js/ui/status/volume.js` (`getMixerControl`), `js/ui/status/rfkill.js` (`getRfkillManager`), and `js/misc/brightnessManager.js` (`globalScale`). These match the adapter entry points in `src/compat/shell51.js` at source level.

The adapter also uses Mutter `Meta.Window` frame/workspace operations and GNOME Shell internal `Main` objects. Version-matched Mutter and GJS sources were not available in this audit environment for a fresh verification. Their behavior, GObject lifecycle, GSettings signals, St/Clutter actor styles and `Gio.DBusProxy` async completion must be checked in the target session. GNOME Shell JavaScript UI modules are private integration points and may change across versions. The metadata restricts the extension to Shell `51`; no compatibility check is bypassed.

The source guard in `npm run check` validates JavaScript syntax and local relative import paths. It does not resolve `resource:///` or `gi://` imports; those require GJS in the target environment. GTK4/Libadwaita preferences also require the target runtime. No Shell 51 API is claimed as verified merely because a Node test passed.

Acceptance commands and interactions are in [LOCAL_TESTING.md](LOCAL_TESTING.md). Record actual versions and journal errors, then revise this document with observed results.
