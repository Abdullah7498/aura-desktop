# Aura Desktop 0.1.0-alpha

The dedicated integration branch `integration/aura-v0.1-alpha` consolidates the Task 01–10 implementation history. The integration review reduces unnecessary module restarts for live settings, restores GNOME notification banners when Focus suppression ends, and checks local ES module imports during validation. See `docs/INTEGRATION_REPORT.md` for the full scope and outstanding Fedora acceptance work.

**Elegance without limits.**

This alpha packages Aura Desktop as a single native GNOME Shell extension. It is intended for local acceptance testing on Fedora 45 Workstation, GNOME Shell 51.1, GJS 1.90.2, Wayland.

## Highlights

- Aura Signature themes, configurable dock and panel, Aura Studio, Island, Control Center, and Command.
- Optional Widgets, Mutter-backed Snap, Spaces, Canvas, Context, Focus, Edge, Flow, Morph, and Safe modules.
- Declarative JSON configuration validation, reversible user-level installation, and local memory/CPU benchmark capture.

## Acceptance status

Automated checks pass in Codex Cloud. The Cloud environment does not have GNOME Shell, GJS, or a Fedora Wayland session. Native enabling, visual behavior, D-Bus/hardware integrations, CPU/RAM targets, extension conflicts, and animations still need local testing. No public release is made by this change.

See `docs/INSTALLATION.md`, `docs/CUSTOMIZATION.md`, `docs/PERFORMANCE.md`, `docs/LOCAL_TESTING.md`, and `docs/KNOWN_LIMITATIONS.md`.
