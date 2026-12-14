# Known limitations

- This Cloud host has no GJS, GNOME Shell, GTK4/Libadwaita desktop session, or Fedora 45 runtime. Shell activation, API behavior, layout, accessibility interaction, crashes, and D-Bus integrations remain unverified locally.
- The extension targets GNOME Shell 51. The adapter references version-matched upstream Shell source, but this alpha has not been loaded into an actual 51.1 Wayland session. GNOME Shell private JavaScript modules and status objects may change between Shell releases.
- As with other Shell extensions, keyboard accelerator and panel-area conflicts with other installed extensions are possible. Change Aura shortcuts in Studio if another extension already owns a combination; broad compatibility testing with third-party extension sets has not been done.
- Native panel stays at the top; Shell 51 exposes no supported extension API for moving it or changing the native clock format. Aura panel controls style the existing panel and reorder only Aura-owned indicators.
- Workspace labels in Spaces are Aura metadata. Rules address existing numbered workspaces; Aura does not rename, create, reorder, or persist Mutter workspaces.
- Snap uses Mutter window placement and does not replace Mutter tiling policy. Some clients, dialogs, fullscreen windows, and windows which disallow moves/resizes are skipped. Wayland applications retain compositor security constraints.
- Widgets currently appear on the primary monitor. Edge and Island use the primary monitor. Multi-monitor dock placement is configurable; per-monitor Widget, Edge, and Island copies are not implemented.
- `Aura Canvas` previews supported component order; it does not yet provide arbitrary freeform positioning for all shell components. Widget cards have their own move/resize editor.
- Studio's Canvas ordering controls save a preview document; they do not reposition the Dock, Panel or Island. See `docs/FEATURE_MATRIX.md` before treating a control as an implemented desktop action.
- Context is limited to app ID and workspace associations. Flow is limited to its documented allowlisted events/actions and has no general scripting facility.
- Morph captures Shell CPU while theme transitions are requested. There is no public Shell extension API exposing accurate compositor frame-time or GPU timing; the benchmark is not a frame-rate or smoothness test.
- The under-30-MiB Lite idle RAM and near-zero idle CPU values are design targets only. No measurements are published until collected on the target Fedora session.
- Real-time blur and forced GTK/Qt/Electron app themes are not supported. Downloads have no common progress API. Device/service controls may be unavailable on hardware or sessions without the relevant daemon.
- Island uses provider-specific symbolic icons; it does not load MPRIS album artwork or fetch remote artwork. The new extension stylesheet and Studio swatch drawing have only Cloud syntax/structure checks and need real Shell/GTK visual inspection.
- The repository has no declared redistribution license. `aura-desktop.spec` uses `NOASSERTION` for local RPM build experiments; legal/package publication review is outstanding.
- Optional modules are instantiated only when enabled, but their JavaScript source is imported at startup. Fully lazy source loading and a measured memory budget remain future work. Some D-Bus services may still change ownership during asynchronous requests; the audit added cancellation guards, but rapid enable/disable and service restart testing needs a live session.
