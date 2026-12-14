# Recovering Aura Desktop on Fedora

Aura installs only for the current user. Keep a terminal open during the first enable. On a working GNOME session, disable it immediately if Shell behavior is wrong:

```sh
gnome-extensions disable aura-desktop@auradesktop.local
gnome-extensions info aura-desktop@auradesktop.local
```

Inspect the current user's Shell journal:

```sh
journalctl --user -b -o cat /usr/bin/gnome-shell
```

To remove the installation while preserving a backup, run from the repository checkout:

```sh
scripts/uninstall.sh
```

To restore a known backup after disabling Aura, use the printed backup directory:

```sh
scripts/rollback.sh "$HOME/.local/share/gnome-shell/aura-desktop-backups/<backup-directory>"
```

On Wayland, Alt+F2 then `r` does not restart GNOME Shell. Log out and log back in after a removal or rollback when the current Shell session cannot recover.

## If the graphical session is unusable

Switch to a TTY with Ctrl+Alt+F3 and log in as the **same user**. Try the user D-Bus extension command:

```sh
export XDG_RUNTIME_DIR="/run/user/$(id -u)"
export DBUS_SESSION_BUS_ADDRESS="unix:path=$XDG_RUNTIME_DIR/bus"
gnome-extensions disable aura-desktop@auradesktop.local
```

If that command cannot contact the running Shell, move the user extension directory out of GNOME's scan path. This affects the next login; it does not edit system files or GSettings:

```sh
source_dir="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/aura-desktop@auradesktop.local"
recovery_dir="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/aura-desktop-disabled-$(date -u +%Y%m%dT%H%M%SZ)"
test -d "$source_dir" && mv -- "$source_dir" "$recovery_dir"
```

Log out of the affected GNOME session and log back in. Keep the moved directory until the issue is understood. If the install script rejected a symlink at the target, inspect that path manually; the scripts intentionally refuse to move it. Existing dconf/GSettings values remain in place after uninstall or rollback.
