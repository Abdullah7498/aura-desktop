# Aura Desktop 0.1.0-alpha release candidate

**Elegance without limits.** This is a native GNOME Shell 51 extension for cautious local acceptance testing on Fedora 45 GNOME Shell 51.1, GJS 1.90.2, and Wayland. It is not a production release.

## Included

Aura Signature's seven validated presets and GTK4/Libadwaita Studio; modular Dock, Panel, Island, Control Center, Command, Widgets, Snap, Spaces, Canvas preview, Context, Focus, Edge, Flow, Morph, and Safe; a shared lifecycle and configuration engine; user-level install/uninstall/rollback; and local benchmarking tools. See [FEATURE_MATRIX.md](FEATURE_MATRIX.md) for the implemented scope and partial features.

The source has been audited against GNOME Shell 51.1, Mutter 51.1, and GJS 1.90.2 references. The pre-installation pass fixed incompatible Mutter maximize calls, rejected incomplete or symlinked installation targets, and verified the generated ZIP's file list and Shell 51 metadata. No telemetry, permanent custom service, arbitrary theme code, or root requirement for the normal install is introduced.

## Verification and acceptance gate

The final Cloud pass completed 70 Node tests, 39 JavaScript syntax/local-import checks, schema validation, CSS structure checks, installer simulations, and 47-file extension ZIP verification. The generated bundle also completed an isolated install/uninstall/rollback cycle with a preserved custom GSettings value during Task 15. See [PREINSTALLATION_REPORT.md](PREINSTALLATION_REPORT.md).

No Fedora GNOME Shell runtime, GTK visual, Wayland, hardware integration, or target-device memory/CPU result has been observed. The under-30-MiB Lite idle RAM and near-zero added idle CPU values remain targets. Start in a separate test user with Lite and all Shell-facing modules off, then enable modules one at a time using [OWNER_INSTALL.md](OWNER_INSTALL.md) and [LOCAL_TESTING.md](LOCAL_TESTING.md). For failure recovery use [RECOVERY.md](RECOVERY.md); for measurements use [BENCHMARKING.md](BENCHMARKING.md).

## Known limits

The native panel remains at the top; Canvas is a layout preview, not arbitrary Shell surface positioning; widgets, Edge, and Island are primary-monitor only; downloads and real-time blur are unavailable; hardware controls depend on present services. Further limits are tracked in [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md). The repository has no declared redistribution license, so the RPM spec is a local experiment and no public release is prepared.
