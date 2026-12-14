# Aura Desktop

**Aura Desktop** — *Elegance without limits.*

Aura Desktop is a modular native GNOME Shell extension with UUID `aura-desktop@auradesktop.local`. Its deployment target is Fedora 45 Workstation with GNOME Shell 51.1, GJS 1.90.2, GTK4, and Libadwaita. Codex Cloud is used for development and automated checks only; cloud results do not establish compatibility or performance on the target workstation.

Lite mode targets under 30 MB of additional idle RAM and near-zero additional idle CPU. These are design targets; no target-device measurements have been made.

## First milestone

- A modular ES-module Shell entry point with a reversible resource lifecycle.
- Seven Aura Signature visual presets with light/dark appearances and independent layout settings.
- A validated declarative theme JSON import/export editor, component-specific tokens, wallpaper accent sampling, and reduced-motion support.
- Original geometric SVG identity and utility icons; no proprietary Apple artwork or branding.
- A native dock showing favorite and running apps, with four-edge placement, floating or attached layout, monitor selection, launch/focus and context actions, running indicators, magnification, autohide, and optional focused-window edge avoidance.
- A configurable appearance for GNOME's existing top panel, plus optional workspace and Applications indicators. Existing clock, quick settings, and system status items stay native.
- Aura Island: an event-driven activity surface with MPRIS controls, volume/brightness feedback, battery/charging, Bluetooth events, timers, generic notifications, and recording status. Its position, shape, dimensions, opacity, timing, provider switches, and priorities are configurable in Studio.
- Aura Control Center: a configurable native panel menu for Wi-Fi, Bluetooth, volume, brightness, battery, power profiles, dark mode, Night Light, DND, airplane mode, MPRIS, recording, Focus Mode, and Aura performance profiles. Control order and visibility, menu layout and size, panel side, animation, colors, opacity, radius, and named layouts are configurable in Studio.
- Aura Command: a native floating keyboard palette for app and GNOME Settings search, opt-in GNOME file search, safe calculator expressions, theme and profile switching, window/workspace actions, and focus timers. Explicitly authorized desktop app commands and local project folders are supported; query text is never run as a shell command.
- Aura Widgets: optional native desktop cards for clock, calendar, battery, CPU, memory, MPRIS media, local notes, and the shared focus timer. Cards can be enabled independently, moved and resized in edit mode, and CPU/memory share a visibility-aware sampler that stops when the desktop is obscured.
- Aura Snap: keyboard window placement through Mutter's supported window frame operations, configurable layouts/gaps, a per-window floating toggle, and opt-in alternating auto placement for eligible new windows. It skips fullscreen or immovable windows and leaves Mutter as the window manager.
- Aura Spaces: importable validated Work, Personal, and Developer workspace profiles with app groups and placement rules. Rules apply to matching windows and use currently existing numbered workspaces; Aura does not rename, create, or reorder GNOME workspaces.
- Aura Canvas: an in-session visual layout preview for supported Aura surfaces with keyboard-accessible ordering controls; widget cards retain their separate drag/resize editor. The arrangement is saved as validated GSettings data.
- Aura Context: opt-in app-and-workspace rules that switch to an existing Aura Spaces profile only when automatic switching is enabled.
- Aura Focus: configurable shortcut and bounded focus timer using Aura's existing notification suppression, with optional widget hiding.
- Aura Edge: optional left/right edge reveal panel that launches only configured installed desktop applications and supports a configurable keyboard toggle.
- Aura Flow: bounded declarative workspace/window/focus triggers with allowlisted profile, focus timer, and built-in theme actions. Imported rules cannot run commands or code.
- Aura Morph: optional short transitions between Aura appearance presets; transitions are skipped when GNOME reduced motion is enabled.
- Aura Safe: optional last-known-good GSettings snapshot and restore after an invalid configuration update.
- Aura Studio, a native GTK4/Libadwaita preferences window with appearance, theme/color previews and editing, Dock, Panel, Island, Control Center, Command, Widgets, Snap, Spaces, Innovations, Layouts, Animations, Modules, Performance, Profiles, Accessibility, Advanced, and About pages.
- Live validated configuration with undo/redo, atomic rollback, individual and full reset, saved desktop profiles, component color/spacing/opacity/radius controls, and Lite/Balanced/Ultra effect presets.
- Pure configuration validation and lifecycle unit tests.
- Per-user install, reversible uninstall, rollback, and local visual testing instructions.
- GNOME Shell 51 compatibility adapters, per-module fault isolation, and centralized cleanup for signals, timers, actors, and keybindings.

Wallpaper accent extraction is implemented as an opt-in adaptive color feature. Real-time blur is not available in the native Shell renderer and has no control in Aura Studio. Ultra uses supported shadow and animation settings without blur.

Aura Island uses MPRIS, UPower, BlueZ, and GNOME Shell's existing audio, brightness, recording, and notification objects where available. Notification content and app identity are never read; generic notification activity is suppressed while the screen is locked. Downloads have no common progress API and are not shown. Device-specific availability depends on the active session services.

Aura Control Center uses the GNOME Shell brightness manager and audio mixer, GNOME Settings Daemon for airplane mode, and the existing desktop settings plus NetworkManager, BlueZ, UPower, and Power Profiles Daemon. Missing adapters or services are shown as unavailable. System authorization remains authoritative; Aura never elevates privileges or bypasses policy. Network selection and paired-device management remain available through GNOME Quick Settings.

Aura Command searches installed applications through Shell's AppSystem and maps known system settings to GNOME Control Center. File search is off by default; when opted in, GNOME's configured search providers are imported only for `file …` queries and preserve GNOME's enabled/disabled provider list. Search history is never stored. Calculator input uses a bounded arithmetic parser. User commands can only launch installed `.desktop` applications after the user checks an explicit authorization control; project shortcuts open a local folder using the default file manager.

Dock and panel controls are in Preferences. The dock is shown on one selected monitor (or the primary monitor), and falls back to the primary if a selected monitor is unavailable. The native GNOME panel remains at the top; GNOME Shell 51 does not expose a supported extension API for relocating it or changing the clock's date/time format. Panel component ordering applies to Aura's own indicators only. Intelligent hide uses focused-window geometry near the selected dock edge, so it is a simple overlap rule rather than a full window-management policy.

## Development

Read [AGENTS.md](AGENTS.md), the [owner installation guide](docs/OWNER_INSTALL.md), and [local Fedora testing instructions](docs/LOCAL_TESTING.md).

Release notes, installation, recovery, customization, performance capture, and limitations are in `docs/RELEASE_NOTES.md`, `docs/INSTALLATION.md`, `docs/RECOVERY.md`, `docs/CUSTOMIZATION.md`, `docs/PERFORMANCE.md`, and `docs/KNOWN_LIMITATIONS.md`. This branch prepares a local `0.1.0-alpha` acceptance build; it does not publish a public release.

The consolidated integration review is in `docs/INTEGRATION_REPORT.md`. The `integration/aura-v0.1-alpha` branch contains the full Task 01–10 history and the Task 11 integration fixes.

The deep engineering audit is in `docs/ENGINEERING_AUDIT.md`, with a source feature matrix, GNOME 51.1 compatibility evidence, and security findings in the adjacent `FEATURE_MATRIX.md`, `GNOME_COMPATIBILITY.md`, and `SECURITY_AUDIT.md` files. Begin target testing with the cautious first-launch procedure in `docs/LOCAL_TESTING.md`.

Aura Signature visual rules, preset palettes, and Fedora visual acceptance criteria are in `docs/DESIGN_SYSTEM.md`, `docs/THEME_PRESETS.md`, `docs/VISUAL_GUIDELINES.md`, and `docs/VISUAL_ACCEPTANCE.md`.

```sh
npm test
npm run check
npm run package
scripts/package-rpm.sh  # optional; requires Fedora rpmbuild
```

`npm run check` requires `glib-compile-schemas`. Install the packaged directory with `scripts/install.sh dist/aura-desktop@auradesktop.local`. The installer saves any replaced version to a timestamped backup. Use `scripts/uninstall.sh` for reversible removal and `scripts/rollback.sh BACKUP_DIR` to restore a backup. Changes are not installed automatically.

## GNOME Shell API reference

The Shell module integration was checked against upstream GNOME Shell **51.1**, tag commit [`33da068`](https://github.com/GNOME/gnome-shell/tree/33da06854e229c256afd5872fedd83c28cbfa176), including `js/ui/main.js`, `js/ui/layout.js`, `js/ui/panel.js`, `js/ui/search.js`, `js/ui/appDisplay.js`, `js/ui/remoteSearch.js`, `js/ui/quickSettings.js`, `js/ui/popupMenu.js`, `js/ui/slider.js`, `js/ui/screenshot.js`, `js/misc/util.js`, `js/ui/status/{volume,brightness,rfkill,nightLight,doNotDisturb,powerProfiles,network,bluetooth}.js`, and the extension APIs. The Cloud host does not include GNOME Shell or GJS; native runtime and visual behavior still require testing on Fedora 45.

Snap additionally uses Mutter 51.1's `Meta.Window.move_resize_frame()` via the Shell introspection API, respecting move/resize capability and normal-window checks. GNOME 51 does not expose a supported extension API for naming/reordering workspaces, so Spaces labels are profile metadata and placement rules use existing workspace indices only.
