# Aura Desktop pre-installation report

Branch: `verification/aura-v0.1-alpha`, based on `performance/aura-v0.1-alpha`. Target: Fedora 45, GNOME Shell 51.1, GJS 1.90.2, Wayland. Date: 2026-12-14.

## Cloud evidence

- Host is Debian 13. `gsettings`, `glib-compile-schemas`, `dbus-run-session`, Node.js, Python, `zip`, and `unzip` are present. GJS, GNOME Shell, Mutter, GTK4, Libadwaita, Xvfb, and a nested compositor are absent. Debian package metadata has no installable GJS/Shell candidate in this environment. No GNOME desktop runtime test was performed.
- `npm run check`: 69/69 Node tests passed; 39 JavaScript modules passed syntax and relative-import checks; 27 Aura-scoped CSS rules passed structural checks; installer, uninstaller, rollback, RPM script, and benchmark script syntax passed; the schema passed `glib-compile-schemas --strict --dry-run`.
- The schema contract tests compare all 113 GSettings keys and types against Studio's 111 managed keys plus two internal keys. All declared defaults pass Studio validation. This is a source-level test, not a GJS settings read.
- `npm run package`: built and verified a 47-file ZIP with the UUID, Shell 51 metadata, entry points, schema, required source, themes, and assets. The bundler rejects symlinks and unexpected file types or development files.
- An isolated temporary `XDG_DATA_HOME` installed the generated bundle, compiled its schema, exposed 113 keys, uninstalled, and rolled back successfully. A second isolated run used the GSettings keyfile backend and confirmed a custom `dock-icon-size` value of `72` survived reinstall, uninstall, and rollback. Unit tests also simulate replacement, failed moves, incomplete packages, and symlink rejection. No active desktop files were touched.
- `npm ls --all --depth=0` shows no npm dependencies. A source scan found no `eval`, `Function` constructor, or Shell runtime subprocess call; the Python benchmark uses fixed argument arrays.

## Defects fixed in this branch

The installer and rollback script now reject packages missing required entry points, stylesheet, runtime source, or schema before moving an existing installation. Install, uninstall, and rollback reject a symlink at the extension target, including a dangling one. Regression tests cover these cases. Packaging now rejects symlinks and unexpected files, and verifies exact ZIP membership and metadata after build.

Mutter 51.1 source revealed that the adapter used obsolete `Meta.Window.get_maximized()` and passed flags to `maximize()`/`unmaximize()`. The adapter now uses `is_maximized()` and the zero-argument methods, matching Mutter and GNOME Shell 51.1 source. A mock-window regression test checks those call signatures. Actual introspection and window behavior still need Fedora testing.

## Source-level compatibility

The GNOME Shell 51.1 source at commit `33da06854e229c256afd5872fedd83c28cbfa176`, Mutter 51.1 at `9134e3a5869ce232bf95b77519005865747ba603`, and GJS 1.90.2 at `4a9ae2216ee378a8b92d6395d5670689c2e1b90d` support the source-level findings in [GNOME_COMPATIBILITY.md](GNOME_COMPATIBILITY.md). St/Clutter introspection behavior, D-Bus services, GTK preferences rendering, and Wayland interaction remain unverified. `shell-version: ["51"]` is present; compatibility checks are not bypassed.

## Decision and remaining blockers

**Ready for cautious installation in a separate Fedora test user, with recovery access; not ready to claim runtime acceptance or performance targets.** Start with Lite and all optional modules off, then enable one module at a time. The current schema defaults enable several optional modules; the first-launch commands intentionally override them in the test account without resetting an existing user's configuration. See [LOCAL_TESTING.md](LOCAL_TESTING.md) and [RECOVERY.md](RECOVERY.md).

Required target observations: first Shell enable without errors, preferences startup, per-module functionality and cleanup, native panel/Quick Settings preservation, lock-screen privacy, D-Bus service absence/authorization, monitor and Wayland behavior, other-extension conflicts, visual quality, repeated enable/disable cycles, and paired RAM/CPU measurements. Cloud tests cannot resolve these. The full source classification is in [FEATURE_MATRIX.md](FEATURE_MATRIX.md); performance protocol is in [BENCHMARKING.md](BENCHMARKING.md).
