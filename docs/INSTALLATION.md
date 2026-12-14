# Installation and recovery

Aura Desktop's normal install is per-user. It writes only below `${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/` and does not need `sudo`.

## ZIP install

On Fedora 45, install the build requirements (`nodejs`, `glib2-devel`, `zip`, and `unzip`) and run from the checkout:

```sh
npm run check
npm run package
scripts/install.sh dist/aura-desktop@auradesktop.local
```

Then enable the extension and open Aura Studio:

```sh
gnome-extensions enable aura-desktop@auradesktop.local
gnome-extensions prefs aura-desktop@auradesktop.local
```

The installer validates the extension UUID, stages a copy, compiles its GSettings schema, and keeps an existing installation as a timestamped backup. If replacement fails before installation completes, it attempts to restore the previous directory. No system files are modified.

## Fedora RPM build (optional)

A noarch spec is provided for local testing. On Fedora with `rpm-build` and `glib2-devel` installed:

```sh
scripts/package-rpm.sh
```

The RPM installs under `/usr/share/gnome-shell/extensions/` and thus requires normal RPM installation privileges. It is separate from the recommended user-level install. This repository has not yet declared its redistribution license; the spec uses `NOASSERTION`, and the RPM is not ready for public redistribution review.

## Recovery

From a terminal in the affected user session:

```sh
gnome-extensions disable aura-desktop@auradesktop.local
scripts/uninstall.sh
```

Uninstall moves the extension into `~/.local/share/gnome-shell/aura-desktop-backups/`. Restore a previous copy with:

```sh
scripts/rollback.sh ~/.local/share/gnome-shell/aura-desktop-backups/BACKUP_DIRECTORY
```

If the Shell is unstable, disable Aura from a TTY or another session with `gnome-extensions disable aura-desktop@auradesktop.local`, then log out and back in. Under Wayland, Alt+F2 `r` is not a Shell restart path. Keep the backup directory until local testing is complete.
