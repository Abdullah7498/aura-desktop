# Deep engineering audit — Aura Desktop 0.1.0-alpha

## Findings and fixes

No GNOME runtime crash has been observed or ruled out: this Cloud host cannot run Shell 51.1. A source-level high-priority gap was confirmed: Studio could enable Focus Mode when Command, Control Center and Focus were off, while selective refresh left the notification handler absent. Runtime now starts or tears down the shared handler when this state changes and captures the prior banner setting before first suppression.

Other high-priority findings fixed here: an MPRIS player could finish connecting after its owner disappeared; Island UPower and Control Center MPRIS completion paths could act after disable; Island media action requests did not finish their async D-Bus result; Control Center subscribed twice to notification banner changes; Studio loaded import files into memory before enforcing JSON length; installer/rollback accepted symlink trees and preserved writable modes. The patched paths guard stale completions, finish media calls, use one banner listener, preflight native JSON files, and stage safer extension trees. Isolated install/rollback tests cover symlink rejection and existing recovery paths.

The audit did not find `eval`, dynamic Function construction, arbitrary search-input execution, an untrusted ZIP extraction path, a daemon or telemetry. Source review is not a runtime security guarantee. Individual module startup failures are isolated by `ModuleManager`; signals, timers, actors and keybindings use lifecycle scopes, with manual D-Bus disconnection in service adapters. Async cancellation guards remain an area for Fedora stress testing.

## Test quality and performance

Pure configuration/theme/model tests exercise rejection and boundary behavior. The installer test runs real scripts in a temporary XDG data directory with a fake `gnome-extensions` binary and injected move failures; it is meaningful but does not simulate a live Shell. The refresh-policy test only verifies pure policy decisions and cannot prove that Shell signal ordering is correct. `npm run check` supplies syntax, local import and schema gates; GJS runtime, actor layout, D-Bus permissions and visual accessibility remain untested.

Static optional-module imports still load code at startup, although actors/services start only for enabled modules. Most integrations are event-driven. Widgets intentionally sample CPU/memory only while visible; Island ticks once per second only during a timer. The shared Control Center and Island may each subscribe to some system objects when both enabled; native Shell mixer/brightness managers are reused. Structural settings still rebuild the runtime. No benchmark was run on Fedora, so the under-30-MiB Lite RAM and near-zero idle CPU targets have no result. Collect baseline and module deltas using [PERFORMANCE.md](PERFORMANCE.md).

## Acceptance decision

The source, schema, installer and package pass Cloud checks, and a cautious first launch can be attempted in a separate Fedora test account. **The extension is not yet validated as working or stable on the target GNOME 51.1 Wayland session.** Do not use it as the primary desktop configuration until the [local checklist](LOCAL_TESTING.md) and recovery cycles pass. Do not publish the RPM or a public release before target results and a redistribution license are recorded.
