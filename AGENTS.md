# Aura Desktop contributor instructions

## Target and boundaries

- Aura Desktop is a native GNOME Shell extension. The deployment target is Fedora 45 Workstation, GNOME Shell 51.1, GJS 1.90.2, GTK4, and Libadwaita.
- The Codex Cloud host is a development environment, not the target desktop. Do not use its OS, compositor, Shell, graphics, or memory as evidence of target compatibility or performance.
- Keep Shell runtime code in `src/`, preferences in `prefs.js`, and pure logic in `src/core/` so it can be tested without a GNOME session.
- Keep modules independently disableable where possible, and register every signal, source, actor, and stylesheet with the lifecycle manager.
- Prefer GNOME Shell's supported extension API and public GJS/GTK4/Libadwaita APIs. Avoid private Shell internals unless there is no supported extension API; document any such dependency.
- Do not add telemetry, network calls, or background polling. Optimize for low idle work and clean teardown.
- Keep Lite mode's additional idle memory under the 30 MB target and added idle CPU near zero; use event-driven work and do not claim measurements without target-device profiling.
- Never modify operating-system files, require root for normal operation, disable SELinux or GNOME compatibility checks, or evaluate/execute user-supplied theme code.
- Route GNOME Shell 51-specific calls through `src/compat/`; validate adapters against the version-matched upstream Shell source.
- Isolate module startup and teardown failures. Log structured errors and keep unrelated modules available.
- Keep `src/core/refresh-policy.js` limited to settings handled by their active module through a change signal. Validate those settings on change; structural or theme changes still require a runtime rebuild.
- Focus Mode must restore GNOME's prior notification banner preference when Aura is disabled, including during a configuration rebuild.
- Keep Aura Shell CSS scoped to `aura-` actor classes. Bundle `stylesheet.css` in every package and verify style changes in GNOME Shell; structural CSS lint is not a runtime rendering test.

## Development workflow

- Validate the GSettings schema with `glib-compile-schemas --strict --dry-run schemas`.
- Run pure unit tests with `npm test` (Node.js built-in test runner).
- Run `npm run check` for schema and JavaScript syntax checks where the required tools are installed.
- Resolve every local ES module import during `npm run check`; do not assume Node syntax checking proves that Shell imports resolve at runtime.
- For local GNOME integration and visual testing, follow `docs/LOCAL_TESTING.md` on Fedora 45. Cloud-only checks do not establish Shell, Wayland, GTK, graphics, or visual compatibility.
- Build an installable bundle with `npm run package`; install only into the current user's extension directory using the scripts under `scripts/`.
- Do not edit generated bundles by hand. Do not commit machine-local configuration or test artifacts.

## Changes and safety

- Preserve user changes and avoid modifying repository history or pushing to `main`.
- Installation scripts must back up files they replace and support rollback. Uninstall must remove only Aura Desktop-owned files.
- Add or update tests when changing pure configuration, lifecycle, or theme logic.
