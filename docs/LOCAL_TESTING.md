# Local visual and integration testing (Fedora 45)

These steps run on the target Fedora Workstation, not in the Codex Cloud container. Test in a separate GNOME user session or with a recoverable session before relying on the extension daily. Keep a terminal open so you can disable Aura if the Shell UI misbehaves.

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

1. Confirm the Shell enables the extension without JavaScript errors and the original top panel remains interactive.
2. Open Preferences. Try all seven presets; switch System, Light, and Dark appearance; restart Preferences and confirm settings persist.
3. Export the active theme JSON, import it unchanged, then alter a component radius, opacity, font size, and icon size within supported bounds. Confirm invalid contrast and unsupported keys are rejected.
4. Enable wallpaper accent, change GNOME's wallpaper, and confirm the accent updates once per wallpaper change. Disable it and confirm the selected preset accent returns.
5. Turn off GNOME animations and confirm Aura transitions stop. Check contrast for dock and panel in both appearances.
6. Pin and unpin apps in GNOME Favorites. Confirm favorite and currently running apps appear, buttons activate the corresponding app, and the dock remains centered on the primary display.
7. With autohide enabled, move the pointer to the dock's screen-edge reveal strip, move onto the dock, then move away and confirm the dock fades after a short delay. Repeat for all three positions.
8. Check keyboard navigation, accessible names, overview/fullscreen behavior, multiple monitors, fractional scaling, and session lock/unlock.
9. Disable the extension and confirm the Shell's top panel styling and all dock actors return to their prior state.
10. Re-enable, then verify user-level removal and recovery:

   ```sh
   scripts/uninstall.sh
   scripts/rollback.sh ~/.local/share/gnome-shell/aura-desktop-backups/<backup-directory>
   ```

Record actual GNOME/GJS versions, session type, display configuration, and observed issues. Do not infer performance, compatibility, or visual results from an unrun checklist.
