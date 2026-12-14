#!/usr/bin/env bash
set -euo pipefail

uuid='aura-desktop@auradesktop.local'
backup=${1:-}
[[ -n "$backup" && -d "$backup" ]] || { echo "Usage: $0 BACKUP_DIRECTORY" >&2; exit 2; }
[[ -f "$backup/metadata.json" ]] || { echo 'Backup metadata.json is missing.' >&2; exit 2; }
[[ ! -L "$backup" && -z "$(find "$backup" -type l -print -quit)" ]] || { echo 'Backup symlinks are not allowed.' >&2; exit 2; }
for required in extension.js prefs.js stylesheet.css src/core/runtime.js schemas/org.gnome.shell.extensions.aura-desktop.gschema.xml; do
  [[ -f "$backup/$required" ]] || { echo "Backup is missing $required." >&2; exit 2; }
done
grep -Fq '"uuid": "aura-desktop@auradesktop.local"' "$backup/metadata.json" || { echo 'Backup UUID does not match Aura Desktop.' >&2; exit 2; }
base="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions"
target="$base/$uuid"
[[ ! -L "$target" ]] || { echo 'Extension path is a symlink; refusing to replace it.' >&2; exit 2; }
backup_root="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/aura-desktop-backups"
mkdir -p "$base" "$backup_root"
stage=$(mktemp -d "$base/.aura-rollback.XXXXXX")
current=''
cleanup() {
  rm -rf -- "$stage"
  if [[ -n "$current" && -e "$current" && ! -e "$target" ]]; then
    mv -- "$current" "$target" || echo "Automatic recovery failed; restore manually from: $current" >&2
  fi
}
trap cleanup EXIT
cp -a "$backup/." "$stage/"
chmod -R go-w "$stage"
command -v glib-compile-schemas >/dev/null || { echo 'glib-compile-schemas is required to validate the backup.' >&2; exit 2; }
glib-compile-schemas --strict "$stage/schemas"
if [[ -e "$target" ]]; then
  current="$backup_root/$(date -u +%Y%m%dT%H%M%SZ)-before-rollback"
  [[ ! -e "$current" ]] || { echo "Backup path already exists: $current" >&2; exit 1; }
  mv -- "$target" "$current"
  echo "Current installation saved to: $current"
fi
mv -- "$stage" "$target"
current=''
trap - EXIT
echo "Restored backup to: $target"
