# Aura Desktop 0.1.0-alpha QA report

## Scope and result

This report covers repository checks in Codex Cloud and source inspection through the final alpha candidate. It is not a Fedora GNOME runtime sign-off. No public release is made from this branch.

### Cloud-verified

- `npm run check`: 70 Node tests pass, including configuration/theme/automation validation, lifecycle/module behavior, Focus owner policy, schema/default and release-identity contracts, Mutter 51 maximize method signatures, and successful and failed install/uninstall recovery paths.
- `npm run check`: JavaScript syntax and local ES module import resolution, Aura stylesheet structure, install/uninstall/rollback/RPM shell syntax, Python benchmark syntax, and strict GSettings schema validation pass. Shell CSS rendering is not verified in Cloud.
- `npm run package`: creates the extension directory and verifies the 47-file ZIP, required files, UUID, and Shell 51 metadata. `unzip -t` and the generated SHA-256 checksum validate the exact Cloud artifact.
- Shell source references are checked against cached GNOME Shell 51.1 and Mutter 51.1 source. These checks establish that referenced APIs exist in the target source, not that GJS behavior works in the target session.
- Security scan: no `eval`, dynamic Function construction, shell execution of search input, or outbound telemetry found. GNOME Control Center launches use a fixed panel allowlist; Flow and theme JSON use schema validation and do not execute imported content.
- Installer failure tests verify previous installation recovery; uninstall tests verify files remain installed when extension disable fails.
- `scripts/benchmark.py --help` runs. The script has not collected target desktop measurements.

### Fixed during this audit

- Fixed Aura Edge initialization using an undefined `lifecycle` binding; setup is now owned by the module scope, so the optional panel can start and clean up.
- Replaced accumulating widget render signal scopes with one disposable scope per widget render.
- Replaced accumulating MPRIS proxy cleanup closures with one cleanup for the current media proxy.
- Scoped transient Island, Canvas, and Edge render signals, and centralized Control Center UI signal cleanup.
- Validated Canvas, Focus, and Edge accelerators during runtime configuration reads so malformed external settings cannot silently register invalid keybindings.
- Made failed installation replacement restore its prior directory; made uninstallation stop safely when extension disable fails.
- Avoided rebuilding every module for module-owned live setting changes and Aura Safe snapshot writes, while retaining configuration validation and recovery for external edits.
- Restored GNOME notification banners when the Focus notification owner is disabled.
- Guarded stale D-Bus proxy completions, removed a duplicate banner listener, bounded Studio JSON file imports, and rejected symlink trees in installer/rollback staging.
- Fixed Focus Mode activation from Studio when all Focus-capable visual modules are off.
- Corrected obsolete Mutter maximize calls to the 51.1 API, rejected incomplete install/rollback packages and symlink targets, and restricted ZIP inputs to expected files.
- Aligned the private package version with `0.1.0-alpha` and added a safe, separate-user, module-off first-launch guide. The RPM spec retains its conventional `Version: 0.1.0` and alpha `Release` fields.

### Not verified here

The Cloud image has no `gjs`, `gnome-shell`, or `rpmbuild` executable and is not Fedora 45 GNOME Shell 51.1 Wayland. Therefore the following need the target workstation:

- Enabling/disabling under GNOME Shell, preferences-window behavior, GJS introspection, signal timing, actor stacking, keyboard navigation, contrast, reduced-motion behavior, fractional scaling, and multi-monitor interaction.
- D-Bus/session services and hardware controls: UPower, MPRIS, BlueZ, NetworkManager, power profiles, brightness, audio, notifications, screen recording, and permissions.
- Focus banner restoration, recovery from actual invalid GSettings edits, third-party extension conflicts, clean repeated Shell enable/disable cycles, and compositor stability.
- Lite-mode PSS/RSS and idle CPU targets, per-module overhead, real session enable/disable trends, GPU load, and perceived animation smoothness/frame pacing.
- Building/installing/removing the RPM. `scripts/package-rpm.sh` was invoked and stopped as designed because `rpmbuild` is not installed in Cloud. The spec uses `License: NOASSERTION`; public redistribution requires license and RPM policy review.

See `docs/LOCAL_TESTING.md` and `docs/PERFORMANCE.md` for the target acceptance procedure. Record captured output and actual Fedora/GNOME/GJS/session versions before changing any status in this report.
