# Performance engineering audit

Scope: source review and Cloud validation on `performance/aura-v0.1-alpha`. This Cloud container has no GNOME Shell 51.1/GJS 1.90.2 Wayland session; no target RAM, CPU, GPU, startup, or frame-time measurement was possible.

## Issues found and source changes

| Area | Source issue | Change | Expected effect; runtime status |
| --- | --- | --- | --- |
| Configuration startup | `readSettings()` contained duplicate reads of two nonexistent GSettings keys (`snap-shortcuts`, `snap-float-shortcut`). | Removed duplicate block and added schema-backed regression test. | Prevents a configuration exception during startup; requires Fedora enable test. |
| Dock | Focus changes rebuilt every app actor, icon, context menu, and signal scope even when the app list did not change. Bursty app events repeated the work. | Focus only updates intelligent hide. App/favorite events share one idle render; unchanged views are skipped, and running-state changes update only their indicator. Idle source is removed on disable. | Fewer actor allocations and layout invalidations; needs live interaction and CPU measurement. |
| Island | Each timer second rebuilt the header and expanded activity rows. | Timer updates its existing labels in place. Lock state defers activity rendering until unlock. | Less redraw and actor churn; needs live timer/lock testing. |
| Widgets | Clock-only display was recreated every 15 seconds even though it shows minutes. | Shared timer uses 30 seconds for clock, 60 for calendar-only, 15 for focus; clock refreshes only when minute changes. Existing visibility checks still stop updates. | Fewer allocations while visible; clock may show the previous minute for up to 30 seconds. |
| Control Center | Hardware, media, and recorder watchers started for controls omitted from the layout. | Watchers now start only for enabled controls. | Less D-Bus and signal work; needs a live control toggle test. |
| Benchmarking | No one-session comparison of profiles or manual interaction phases. | Added profile and scenario commands with raw samples, medians, override snapshots, and restoration. | Repeatable target-device capture; no Cloud performance result. |

## Lifecycle and remaining risks

Dock's pending idle source is canceled at teardown; widget timers and Island timers are canceled by their existing lifecycle paths. Control Center service watchers use the module lifecycle and cancellable D-Bus requests. The new timer label map is replaced on each Island render and cannot grow beyond visible activities. Dock's snapshot only retains the current ordered IDs and running state.

Structural configuration and theme updates still rebuild the complete runtime, including unaffected modules. This is coalesced to one idle refresh, but frequent slider changes can still trigger repeated rebuilds. A per-module update path would require live Shell validation to preserve ordering and native panel state. Optional JavaScript modules are still statically imported at extension startup. Studio builds its pages eagerly. The Command palette performs synchronous app/window enumeration on each query; file search is on demand and cancelable, with results bounded to 18. These are follow-up profiling candidates, not measured bottlenecks.

No real-time blur or continuous effects were added. Lite's memory and CPU objectives and visual smoothness must be tested using [BENCHMARKING.md](BENCHMARKING.md) on the target machine.
