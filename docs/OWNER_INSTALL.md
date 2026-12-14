# Owner installation: 0.1.0-alpha release candidate

Use a separate Fedora 45 GNOME 51.1 Wayland test user. Keep a terminal open. This build has passed Cloud source and packaging checks, but it has not run in the target Shell session. The first launch starts in Lite with all Shell-facing modules off; turn them on individually in Aura Studio after the core startup check.

Prerequisites: `git`, Node.js/npm, `glib-compile-schemas`, `zip`, and `unzip`. These are build tools; the extension installer itself runs as your normal user and never uses `sudo`.

Copy and paste in a terminal as the test user:

```sh
(
set -e
gnome-shell --version
gjs --version
echo "${XDG_SESSION_TYPE:-unknown}"
git clone --branch release/aura-v0.1.0-alpha --single-branch https://github.com/Abdullah7498/aura-desktop.git aura-desktop-v0.1.0-alpha
cd aura-desktop-v0.1.0-alpha
npm run check
npm run package
scripts/install.sh dist/aura-desktop@auradesktop.local

schema_dir="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/aura-desktop@auradesktop.local/schemas"
schema=org.gnome.shell.extensions.aura-desktop
gsettings --schemadir "$schema_dir" set "$schema" performance-profile lite
for key in dock-enabled panel-enabled island-enabled control-center-enabled command-enabled widgets-enabled snap-enabled spaces-enabled canvas-enabled context-enabled focus-enabled edge-enabled flow-enabled morph-enabled; do
    gsettings --schemadir "$schema_dir" set "$schema" "$key" false
done

gnome-extensions enable aura-desktop@auradesktop.local
gnome-extensions info aura-desktop@auradesktop.local
journalctl --user -b -o cat /usr/bin/gnome-shell | tail -80
)
```

Confirm the versions and `wayland` session type before treating the result as target verification. If the freshly copied extension is not found, log out and back in, then run the `gnome-extensions enable` and inspection commands again. Open Studio with `gnome-extensions prefs aura-desktop@auradesktop.local`, then enable Dock, Panel, and optional modules one at a time. Follow [LOCAL_TESTING.md](LOCAL_TESTING.md) for the full acceptance checklist and [PERFORMANCE.md](PERFORMANCE.md) for measurements.

If the Shell misbehaves, run `gnome-extensions disable aura-desktop@auradesktop.local`. From the checkout, `scripts/uninstall.sh` moves the installation to a timestamped backup. See [RECOVERY.md](RECOVERY.md) for rollback and TTY recovery. The install, uninstall, and rollback scripts leave your GSettings values intact.

The SHA-256 file produced for a Cloud-built ZIP authenticates **that exact ZIP**. A ZIP rebuilt locally may have a different hash because ZIP timestamps are not normalized. Use the source branch and `npm run package` for a fresh local build; do not compare its hash to the Cloud artifact as though the build were reproducible.
