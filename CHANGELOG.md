# Changelog

## 0.1.0-alpha visual refinement

- Added an Aura-scoped native Shell stylesheet with hover, selected and focus states; included it in ZIP and RPM build inputs.
- Refined Dock margins and a shared token-styled tooltip; rounded the floating Panel and Studio preset swatches.
- Added Island activity icons and text truncation, and Command result truncation.
- Honored theme motion overrides and GNOME reduced motion across Island and Control Center.

## 0.1.0-alpha integration review

- Consolidated Task 01–10 history on `integration/aura-v0.1-alpha`.
- Validated module-owned live settings without rebuilding unrelated Shell modules.
- Restored the previous GNOME notification banner setting on Focus module teardown.
- Added local ES module import resolution to the repository check.
- Staged and validated rollback backups before replacing an installation; added recovery for failed replacement.

## 0.1.0-alpha — 2026-12-14

First local acceptance build.

- Native modular GNOME Shell extension foundation and GTK4/Libadwaita Aura Studio.
- Aura Signature themes, Dock, Panel, Island, Control Center, Command, Widgets, Snap, Spaces, Canvas, Context, Focus, Edge, Flow, Morph, and Safe.
- Validated GSettings configuration, lifecycle scopes, user-level installer/uninstaller/rollback, test suite, and Fedora performance capture scripts.
- Known compatibility and runtime gaps are listed in `docs/KNOWN_LIMITATIONS.md`.
