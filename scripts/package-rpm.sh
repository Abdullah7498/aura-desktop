#!/usr/bin/env bash
set -euo pipefail

version='0.1.0-alpha'
root="$(cd -- "$(dirname -- "$0")/.." && pwd)"
command -v rpmbuild >/dev/null || { echo 'rpmbuild is required (install rpm-build on Fedora).' >&2; exit 2; }
command -v tar >/dev/null || { echo 'tar is required.' >&2; exit 2; }
work=$(mktemp -d "${TMPDIR:-/tmp}/aura-rpm.XXXXXX")
cleanup() { rm -rf -- "$work"; }
trap cleanup EXIT
stage="$work/aura-desktop-$version"
mkdir -p "$stage"
for path in metadata.json extension.js prefs.js stylesheet.css src schemas assets README.md docs scripts aura-desktop.spec; do
  cp -a "$root/$path" "$stage/$path"
done
tarball="$work/aura-desktop-$version.tar.gz"
tar -C "$work" -czf "$tarball" "aura-desktop-$version"
rpmbuild --define "_topdir $work/rpmbuild" -tb "$tarball"
mkdir -p "$root/dist"
shopt -s nullglob
rpms=("$work/rpmbuild/RPMS/noarch/aura-desktop-"*.rpm)
(( ${#rpms[@]} > 0 )) || { echo 'rpmbuild completed without producing a noarch RPM.' >&2; exit 1; }
cp -a "${rpms[@]}" "$root/dist/"
printf 'Created RPM under %s/dist\n' "$root"
