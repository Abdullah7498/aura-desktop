# Local visual and integration testing (Fedora 45)

These steps run on the target Fedora Workstation, not in the Codex Cloud container. Test in a separate GNOME user session or with a recoverable session before relying on the extension daily. Keep a terminal open so you can disable Aura if the Shell UI misbehaves.

## First-installation checklist

1. In a separate Fedora test user, verify `gnome-shell --version`, `gjs --version`, and `echo "$XDG_SESSION_TYPE"` match the target.
2. From this reviewed branch, run `npm run check` and `npm run package`.
3. Run `scripts/install.sh dist/aura-desktop@auradesktop.local`. Confirm its printed destination is under your home directory.
4. Apply the Lite and module-off GSettings commands below **before** enabling Aura.
5. Keep a terminal open. Run `gnome-extensions enable aura-desktop@auradesktop.local`, inspect its state and the journal, then turn modules on one at a time.
6. If the Shell misbehaves, use [RECOVERY.md](RECOVERY.md). Record observed behavior and benchmark data before any wider use.

## Prerequisites

Install the target desktop's own tools and development packages using Fedora packages: GNOME Shell 51.1, GJS 1.90.2, GTK4, Libadwaita, `glib2-devel`, Node.js, and `zip`/`unzip`. Confirm the live session with:

```sh
gnome-shell --version
gjs --version
echo "$XDG_SESSION_TYPE"
```

The session type should be `wayland`. Compare reported versions to the target before treating results as target-version verification.

## Build and install

From a clean checkout:

```sh
npm test
npm run check
npm run package
scripts/install.sh dist/aura-desktop@auradesktop.local
```

The install script only writes to `~/.local/share/gnome-shell/extensions/` and puts any previous Aura installation in `~/.local/share/gnome-shell/aura-desktop-backups/`. It does not use `sudo` or change system files.

For package and Cloud verification evidence, read [PREINSTALLATION_REPORT.md](PREINSTALLATION_REPORT.md). Recovery commands for a broken graphical session and a TTY are in [RECOVERY.md](RECOVERY.md).

## Cautious first launch

Use a separate GNOME test user so its GSettings and other extensions do not affect your daily account. From that account, install the generated `dist/aura-desktop@auradesktop.local` directory. Before enabling, select Lite and turn Shell-facing modules off for a core startup smoke test:

```sh
schema_dir="$HOME/.local/share/gnome-shell/extensions/aura-desktop@auradesktop.local/schemas"
schema=org.gnome.shell.extensions.aura-desktop
gsettings --schemadir "$schema_dir" set "$schema" performance-profile lite
for key in dock-enabled panel-enabled island-enabled control-center-enabled command-enabled widgets-enabled snap-enabled spaces-enabled canvas-enabled context-enabled focus-enabled edge-enabled flow-enabled morph-enabled; do
    gsettings --schemadir "$schema_dir" set "$schema" "$key" false
done
```

Enable Aura, confirm the native panel still responds, and inspect the journal. Then enable Dock, Panel, and each optional module one at a time through Studio and follow the checklist. Keep a terminal open with the disable command below. Existing GSettings values persist through install/uninstall/rollback; the scripts do not reset them.

Enable and inspect the extension:

```sh
gnome-extensions enable aura-desktop@auradesktop.local
gnome-extensions info aura-desktop@auradesktop.local
gnome-extensions prefs aura-desktop@auradesktop.local
journalctl --user -f -o cat /usr/bin/gnome-shell
```

On Wayland, do not use Alt+F2 then `r`; that Shell restart command is unavailable. Log out and back in to restart GNOME Shell. Disable immediately from the terminal if needed:

```sh
gnome-extensions disable aura-desktop@auradesktop.local
```

## Visual and interaction checklist

Use [VISUAL_ACCEPTANCE.md](VISUAL_ACCEPTANCE.md) for the focused visual review, including Shell stylesheet loading, Dock tooltips on every edge, selected/focus states, long-text truncation, Studio window sizing, and reduced-motion behavior.

1. Confirm the Shell enables the extension without JavaScript errors and the original top panel remains interactive.
2. Open Aura Studio. Visit each page in the navigation list. Try all seven theme preview rows; switch System, Light, and Dark appearance; close and reopen Studio to confirm settings persist.
3. Export the active theme JSON, import it unchanged, then alter a component color, radius, opacity, spacing, font size, and icon size within supported bounds. Confirm invalid contrast and unsupported keys are rejected and the previous configuration remains active.
4. Enable wallpaper accent, change GNOME's wallpaper, and confirm the accent updates once per wallpaper change. Disable it and confirm the selected preset accent returns.
5. Turn off GNOME animations and confirm Aura transitions stop. Check contrast for dock and panel in both appearances.
6. Try all four dock edges, floating and attached layouts, and each connected monitor. Disconnect or disable the selected monitor and confirm the dock falls back to the primary display.
7. Pin and unpin apps in GNOME Favorites. Confirm favorites and running apps appear, left click activates an existing window or launches the app, right click offers launch, pin/unpin, and quit, and running apps show an indicator.
8. With autohide enabled, use the edge reveal strip, move onto the dock, then away. Repeat on all four edges. Try intelligent hide with windows overlapping and away from each dock edge. Try magnification with animations both enabled and disabled.
9. In Aura Panel preferences, adjust style, height, margins, Aura workspace/app indicators and their order. Confirm the native clock, quick settings, and system status controls remain functional.
10. In Aura Island preferences, enable/disable providers, change priority and position/shape/size/timing controls, then try the shortcut and mouse/keyboard expand/collapse. Test MPRIS play/pause/skip, volume and brightness changes, battery/charging, Bluetooth connect/disconnect, five minute timer start/cancel/completion, notifications, and screen recording when each service/device is available. Confirm notification contents never appear and no Aura notification appears while locked. Downloads are unavailable because apps do not share a standard progress interface.
11. In Control Center preferences, disable/re-enable controls and reorder Wi-Fi, Bluetooth, volume, brightness, battery, power profiles, appearance toggles, media, recording, Focus, and performance. Change menu size/layout/position/opacity/radius and toggle menu animation (GNOME reduced motion remains authoritative). Save, apply, and delete named Control Center layouts.
12. In Control Center, adjust volume and brightness and verify they track GNOME Shell. Toggle Wi-Fi/Bluetooth and confirm the status changes; open Networks/Devices to reach GNOME’s native detail menus. Try power profile, dark mode, Night Light on supported displays, DND, airplane mode on supported hardware, MPRIS controls, screen recording, Focus Mode restore behavior, and Aura performance profiles. Confirm absent services/hardware display as unavailable and denied system requests do not bypass policy.
13. Open Aura Command with its configurable shortcut. Search and launch apps; search known settings such as Display, Network, and Sound; switch each theme; apply a saved profile; search windows; switch workspaces; minimize/restore the focused window; and verify Up/Down/Enter/Escape keyboard operation and accessible names.
14. In Command, calculate `= (12 + 8) * 2`, copy the result, and try malformed expressions and code-like input to confirm they are rejected. Start and stop a focus timer; change another setting while it runs and confirm the deadline survives the configuration refresh.
15. Enable provider search in Aura Studio and verify it runs only for `file …` searches, respects GNOME's enabled providers, and can be turned off. Confirm search history is not retained. Add a desktop application command, leave authorization unchecked and verify it cannot be saved; check authorization and verify only that app launches. Add/remove a local project folder shortcut.
16. In Performance, try Lite, Balanced, and Ultra; verify individual animation and shadow overrides can be changed. Real-time blur is unavailable. On Lite, confirm Adaptive Colors and magnification turn off. Toggle Dock, Panel, Island, Control Center, and Command in Modules.
17. Save a named desktop profile, change appearance/layout, restore it, then undo and redo changes. Reset a single setting and test Reset all after confirming the dialog.
18. Check keyboard navigation, accessible names, overview/fullscreen behavior, multiple monitors, fractional scaling, and session lock/unlock.
19. In Widgets, independently enable the clock, calendar, battery, media, notes and focus cards; enable CPU or memory only when you want those samples. Enter edit mode with the configured shortcut, drag and resize cards, save a note, page the calendar, and verify layout/notes persist. Confirm resource sampling pauses in Overview and while locked, then resumes after returning.
20. In Snap, configure gap and shortcuts, test all eight layouts on normal windows across monitors, float and restore a window, then opt into auto placement and open new windows. Confirm maximized/fullscreen, transient, non-movable and otherwise unsupported windows are skipped and GNOME still works after disabling Snap.
21. In Spaces, import/export the profiles JSON, apply Work/Personal/Developer, verify application rules use only already-existing numbered workspaces, and launch a configured group. Confirm rules targeting a missing workspace are skipped and Aura does not create or rename workspaces.
22. In Innovations, enable Canvas and open it with Super+Shift+C; reorder components with keyboard accessible controls and confirm it persists. Configure Context rules, first with automatic switching off and then on, and check only matching application/workspace contexts select an existing Spaces profile.
23. Enable Focus, use its configurable shortcut to begin/end a session, test timer expiry, notification banner restoration, and optional widget hiding. Test Edge by hovering either configured edge and by using its shortcut; confirm only configured desktop apps launch and other regions of the desktop remain unaffected.
    Also disable Aura while Focus is active and verify GNOME's prior banner preference returns. Re-enable Aura and confirm Focus behavior is coherent.
    With Command, Control Center and Focus modules all disabled, turn Focus Mode on in Studio. Confirm banners are suppressed; turn it off and confirm the original banner preference returns.
24. Import safe Flow JSON with each supported trigger/action, test profile/focus/theme changes, and confirm unsupported action names, commands, unknown fields, and malformed JSON are rejected. Enable Morph, switch built-in themes with GNOME animation enabled, then repeat with reduced motion enabled. Enable Safe, make a valid configuration change, then use an invalid external GSettings value and confirm recovery to the previous valid configuration.
25. Disable the extension and confirm the native panel styling, indicators, dock actors, Island surface, Control Center menu, Command palette, Widgets, Snap keybindings, Spaces listeners, Canvas/Edge actors, Flow listeners, timers, and other actors return to their prior state.
26. Re-enable, then verify user-level removal and recovery:

   ```sh
   scripts/uninstall.sh
   scripts/rollback.sh ~/.local/share/gnome-shell/aura-desktop-backups/<backup-directory>
   ```

Record actual GNOME/GJS versions, session type, display configuration, and observed issues. Do not infer performance, compatibility, or visual results from an unrun checklist.

## Performance acceptance

After functional acceptance, follow [PERFORMANCE.md](PERFORMANCE.md) and [BENCHMARKING.md](BENCHMARKING.md) in the same Fedora session. Capture paired disabled/Lite runs, all three performance profiles, individual modules, ten enable/disable cycles, and Studio/Dock/Island/Command idle/active/recovered phases. Check that Dock app/favorite updates, Island timer and lock behavior, clock accuracy, and Control Center controls still work. Keep raw JSON and record visual animation behavior separately; the Cloud checks do not supply target performance numbers.
