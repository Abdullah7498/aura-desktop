# Aura Desktop 0.1.0-alpha feature matrix

“Implemented in source” means there is a code path, schema key and relevant Studio control. It does **not** mean the feature has run successfully in GNOME Shell 51.1. Every Shell-facing row requires Fedora runtime verification.

Pre-installation verification checked module registrations in `src/core/runtime.js`, all 113 schema keys and types, defaults, package contents, and isolated script behavior. It did not execute a Shell-facing module. A missing hardware service or version-sensitive Shell API can still make an individual control unavailable; test each row on Fedora.

| Area | Source classification | Scope and acceptance gap |
| --- | --- | --- |
| Core, lifecycle, settings, Safe | Implemented in source; runtime verification required | One extension and UUID, isolated module scopes, validated settings and snapshot recovery. Verify actual GSettings failures and repeated Shell enable/disable. |
| Signature, Themes, Colors | Implemented in source; runtime verification required | Seven presets, validated JSON, light/dark, token overrides, wallpaper accent. Inspect contrast and wallpaper decode on Fedora. |
| Dock | Implemented in source; runtime verification required | Favorites/running apps, actions, four edges, hide, magnification, one selected monitor. Confirm menus, focus and overlap behavior. |
| Panel | Partially implemented | Styles GNOME’s top panel and adds Aura indicators. Native clock formatting and panel relocation are unsupported; only Aura indicators reorder. |
| Island | Partially implemented | MPRIS, UPower, BlueZ, volume, brightness, recording and generic notifications have event handlers. Download progress has no common provider; hardware events and lock behavior need runtime checks. |
| Control Center | Partially implemented | Native panel menu delegates to Shell and D-Bus services. Network/device detail management remains in GNOME Quick Settings. Hardware availability and authorization need runtime checks. |
| Command | Partially implemented | App/settings/window/workspace/theme/profile actions, calculator and opt-in GNOME search provider path exist. Provider results and keyboard behavior need runtime checks; no permanent file index or arbitrary command execution. |
| Studio | Implemented in source; runtime verification required | GTK4/Libadwaita controls, profiles, reset, undo/redo and validated import. No GTK runtime is available in Cloud. |
| Widgets | Partially implemented | Eight native cards, saved position/size, notes, sampled CPU/memory. Primary monitor only; sampling, drag and D-Bus media need runtime checks. |
| Snap | Partially implemented | Mutter frame operations and shortcuts for eligible normal windows. Does not replace Mutter tiling or support all Wayland clients. |
| Spaces | Partially implemented | Profile documents and rules apply to existing workspaces. Workspace names/creation/reordering are unsupported. |
| Focus | Implemented in source; runtime verification required | Timer, banner suppression and restoration, optional widget hiding. Studio-only Focus state now starts the handler; verify on Fedora. |
| Edge | Partially implemented | Left/right reveal and installed desktop app shortcuts. Primary monitor only; hover and key focus need runtime checks. |
| Canvas | Preview only | Ordering document and native preview controls exist. Saved order is not applied as arbitrary physical component positions. Studio labels it “Layout preview.” |
| Context and Flow | Implemented in source; runtime verification required | Context chooses existing profiles; Flow has allowlisted triggers/actions. No imported code or arbitrary commands. |
| Morph | Partially implemented | Optional Aura actor opacity transition on preset change; no measured frame pacing or compositor transition guarantee. |
| Adaptive Colors | Implemented in source; runtime verification required | Wallpaper change signals and native image decode feed accent extraction. Confirm image loading and resource cleanup on Fedora. |

Studio exposes no blur, download progress, native panel relocation or workspace naming control. Canvas’s ordering controls affect its preview document; they should not be interpreted as a full desktop layout editor. Control Center’s Focus switch previously could become inert when every Focus-capable module was off; the audit fixes that path.
