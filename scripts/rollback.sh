#!/usr/bin/env bash
set -euo pipefail

uuid='aura-desktop@auradesktop.local'
backup=${1:-}
[[ -n "$backup" && -d "$backup" ]] || { echo "Usage: $0 BACKUP_DIRECTORY" >&2; exit 2; }
[[ -f "$backup/metadata.json" ]] || { echo 'Backup metadata.json is missing.' >&2; exit 2; }
grep -Fq '"uuid": "aura-desktop@auradesktop.local"' "$backup/metadata.json" || { echo 'Backup UUID does not match Aura Desktop.' >&2; exit 2; }
base="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions"
target="$base/$uuid"
backup_root="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/aura-desktop-backups"
mkdir -p "$base" "$backup_root"
if [[ -e "$target" ]]; then
  current="$backup_root/$(date -u +%Y%m%dT%H%M%SZ)-before-rollback"
  [[ ! -e "$current" ]] || { echo "Backup path already exists: $current" >&2; exit 1; }
  mv -- "$target" "$current"
  echo "Current installation saved to: $current"
fi
cp -a "$backup" "$target"
if command -v glib-compile-schemas >/dev/null; then
  glib-compile-schemas --strict "$target/schemas"
else
  echo 'glib-compile-schemas unavailable; schema compilation must be done on Fedora before enabling.' >&2
fi
echo "Restored backup to: $target"
