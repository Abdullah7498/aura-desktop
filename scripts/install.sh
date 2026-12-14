#!/usr/bin/env bash
set -euo pipefail

uuid='aura-desktop@auradesktop.local'
source_dir=${1:-}
[[ -n "$source_dir" && -d "$source_dir" ]] || { echo "Usage: $0 PATH_TO_PACKAGED_EXTENSION_DIRECTORY" >&2; exit 2; }
[[ -f "$source_dir/metadata.json" ]] || { echo 'Package metadata.json is missing.' >&2; exit 2; }
[[ ! -L "$source_dir" && -z "$(find "$source_dir" -type l -print -quit)" ]] || { echo 'Package symlinks are not allowed.' >&2; exit 2; }
for required in extension.js prefs.js stylesheet.css src/core/runtime.js schemas/org.gnome.shell.extensions.aura-desktop.gschema.xml; do
  [[ -f "$source_dir/$required" ]] || { echo "Package is missing $required." >&2; exit 2; }
done
grep -Fq '"uuid": "aura-desktop@auradesktop.local"' "$source_dir/metadata.json" || { echo 'Package UUID does not match Aura Desktop.' >&2; exit 2; }
command -v glib-compile-schemas >/dev/null || { echo 'glib-compile-schemas is required (install glib2-devel on Fedora).'; exit 2; }

base="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions"
target="$base/$uuid"
[[ ! -L "$target" ]] || { echo 'Extension path is a symlink; refusing to replace it.' >&2; exit 2; }
backup_root="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/aura-desktop-backups"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
mkdir -p "$base" "$backup_root"
stage=$(mktemp -d "$base/.aura-install.XXXXXX")
backup=''
cleanup() {
  rm -rf -- "$stage"
  if [[ -n "$backup" && -e "$backup" && ! -e "$target" ]]; then
    mv -- "$backup" "$target" || echo "Automatic recovery failed; restore manually from: $backup" >&2
  fi
}
trap cleanup EXIT
cp -a "$source_dir/." "$stage/"
chmod -R go-w "$stage"
glib-compile-schemas --strict "$stage/schemas"
if [[ -e "$target" ]]; then
  backup="$backup_root/$stamp-installed"
  [[ ! -e "$backup" ]] || { echo "Backup path already exists: $backup" >&2; exit 1; }
  mv -- "$target" "$backup"
  echo "Previous installation backed up to: $backup"
fi
mv -- "$stage" "$target"
backup=''
trap - EXIT
echo "Installed to: $target"
echo "Enable with: gnome-extensions enable $uuid"
