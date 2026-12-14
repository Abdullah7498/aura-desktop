# User-level installation and recovery

Aura Desktop's normal install is per-user. It writes only below `${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/` and does not need `sudo`.

## First installation on Fedora 45

Use a separate GNOME 51.1 Wayland test user. Install the build requirements (`git`, `nodejs`, `glib2-devel`, `zip`, and `unzip`) through Fedora if missing. The complete copy-paste command sequence, including the Lite and module-off settings **before enabling Aura**, is in [OWNER_INSTALL.md](OWNER_INSTALL.md). From the release branch checkout, the build and user install commands are:

```sh
npm run check
npm run package
scripts/install.sh dist/aura-desktop@auradesktop.local
```

Apply the first-launch GSettings commands in [OWNER_INSTALL.md](OWNER_INSTALL.md), then enable the extension and open Aura Studio:

```sh
gnome-extensions enable aura-desktop@auradesktop.local
gnome-extensions prefs aura-desktop@auradesktop.local
```

The installer validates the extension UUID, stages a copy, compiles its GSettings schema, and keeps an existing installation as a timestamped backup. If replacement fails before installation completes, it attempts to restore the previous directory. No system files are modified.

`npm run package` creates `dist/aura-desktop@auradesktop.local.zip` and a matching installable directory. The installer accepts the directory, **not a ZIP file**. Build only from the reviewed release branch. The generated ZIP's checksum file is provided with the Cloud artifact; a fresh local build may have a different SHA-256 because ZIP timestamps are not normalized.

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

For exact same-user D-Bus and TTY fallback commands, see [RECOVERY.md](RECOVERY.md). Installation and rollback were tested in an isolated Cloud directory, not an active Fedora session.
