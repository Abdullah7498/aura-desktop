#!/usr/bin/env bash
set -euo pipefail

uuid='aura-desktop@auradesktop.local'
base="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions"
target="$base/$uuid"
backup_root="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/aura-desktop-backups"
if [[ ! -e "$target" ]]; then
  echo 'Aura Desktop is not installed for this user.'
  exit 0
fi
if command -v gnome-extensions >/dev/null; then
  gnome-extensions disable "$uuid" || echo 'Could not disable in the current session; log out before removing the backup.' >&2
fi
mkdir -p "$backup_root"
backup="$backup_root/$(date -u +%Y%m%dT%H%M%SZ)-uninstalled"
[[ ! -e "$backup" ]] || { echo "Backup path already exists: $backup" >&2; exit 1; }
mv -- "$target" "$backup"
echo "Disabled, then moved the installation to: $backup"
echo 'If it was enabled, disable it with: gnome-extensions disable aura-desktop@auradesktop.local'
