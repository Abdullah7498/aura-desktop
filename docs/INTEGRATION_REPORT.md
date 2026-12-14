# Aura Desktop 0.1.0-alpha integration report

## Provenance and architecture

The accessible repository has one unmerged feature branch, `feature/aura-signature-design-system`, and one draft PR (#1). Its linear commits contain Task 01 foundation (`5dcf43a`), Task 02 design (`95fc2ee`), Task 03 Dock/Panel (`737dfae`), Task 04 Studio (`96c5f2d`), Task 05 Island (`657f06b`), Task 06 Control Center (`3749fff`), Task 07 Command (`0db2f2e`), Task 08 Widgets/Snap/Spaces (`24a34cc`), Task 09 innovations (`d84bb98`), and Task 10 QA (`0e93ae5`). No separate task branches were present on `origin`; none was inaccessible. The dedicated integration branch starts from the Task 10 head. No merge conflict occurred and no duplicate implementation was removed: the modules already shared one UUID, entry point, schema, lifecycle, design engine, compatibility adapter and Studio.

`extension.js` owns one `AuraRuntime`. Runtime validates GSettings and declarative themes, resolves tokens, then starts each enabled module through `ModuleManager` and a separate `Lifecycle`. Module failure is isolated. The Shell adapter is `src/compat/shell51.js`. Studio uses the same configuration validation and schema. This review adds a selective refresh policy to avoid recreating all modules on changes they already handle internally; invalid external changes still enter validation and Aura Safe recovery. It also restores GNOME's notification banner setting when Focus suppression is torn down.

## Functional scope and limits

Source implementations are present for Core, Signature's seven presets and theme overrides, Dock, native Panel styling, Island, Control Center, Command, Studio, adaptive Colors, Widgets, Snap, Spaces, Focus, Edge, Canvas, Context, Flow, Morph and Safe. All optional modules have schema toggles and lifecycle scopes. Studio exposes their supported settings. No implementation from Tasks 01–10 was missing from the accessible history.

Partially implemented or unavailable behavior is identified in [known limitations](KNOWN_LIMITATIONS.md): Canvas orders supported components but is not a freeform editor; Panel cannot relocate GNOME's native panel; Spaces uses existing workspaces; Widget, Edge and Island surfaces are primary-monitor only; download progress and real-time blur are absent; Morph has no measured frame pacing. These are not presented as completed capabilities.

The visual system uses shared `ThemeEngine` tokens and original SVG assets. Hardcoded values remain for some structural geometry, such as edge sensor width and dock reveal strips; this needs target visual tuning. No target screenshot or contrast inspection was performed. Current runtime imports optional module code statically, although modules start only when enabled; fully lazy code loading is future optimization. Configuration changes that affect structure still rebuild the runtime.

## Checks, security and performance

Cloud checks: `npm run check` passed with 62 tests, 37 JavaScript module syntax and local-import checks, shell and Python syntax checks, and strict GSettings schema validation. `npm run package` created the extension directory and ZIP. Installer/uninstaller failure recovery is covered by tests. Shell 51.1 and Mutter 51.1 source references were inspected in the earlier QA pass; this is source compatibility evidence only.

Themes, profiles and Flow documents are declarative and validated. The command palette never executes raw query text. There is no mandatory telemetry, custom daemon, SELinux change, or privileged normal installation. D-Bus and Shell UI security behavior require Fedora testing. Focus banner restoration was improved in this review, and Command's focus timer now starts the shared notification owner even when the separate Focus and Control Center modules are disabled. No new dependency was added.

No Fedora 45 GNOME Shell 51.1 Wayland session, GJS runtime, or `rpmbuild` is available in Cloud. The under-30-MiB Lite memory and near-zero idle CPU goals remain unmeasured. Use [performance capture](PERFORMANCE.md) on the target workstation; the script measures Shell process memory/CPU, not compositor frame timing. Runtime compatibility, accessibility, monitor handling, conflicts, enable/disable cycles, D-Bus integration, and actual visual polish remain open acceptance items. See the [local checklist](LOCAL_TESTING.md) and [QA report](QA_REPORT.md).

## Local acceptance and recovery

Rollback stages and schema-validates a backup before moving an active installation. If replacement fails, the prior installation is restored. The failure path is covered by the Cloud installer test.

From this checkout on Fedora 45, run `npm run check`, `npm run package`, and `scripts/install.sh dist/aura-desktop@auradesktop.local`; then run `gnome-extensions enable aura-desktop@auradesktop.local` and `gnome-extensions prefs aura-desktop@auradesktop.local`. To recover, run `gnome-extensions disable aura-desktop@auradesktop.local`, `scripts/uninstall.sh`, then `scripts/rollback.sh ~/.local/share/gnome-shell/aura-desktop-backups/<backup-directory>` if restoring a saved copy. The exact backup directory is printed by the scripts. Build the optional RPM on Fedora with `scripts/package-rpm.sh` after installing `rpm-build`; the repository still needs a redistribution license before public packaging.

Recommended next step: execute the full Fedora checklist, collect benchmark JSON for baseline/Lite/module cycles, resolve any actual GJS or visual defects, and revisit alpha status after target evidence is recorded. No public release or main merge has been made.
