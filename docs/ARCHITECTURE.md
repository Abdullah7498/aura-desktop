# Architecture

Aura Desktop runs as one native GNOME Shell 51 extension. It adds no daemon, network client, or required runtime dependency. Shell integration sits behind the version adapter; pure validation and theme logic remains testable without GJS.

Runtime layers: extension entry point → AuraRuntime → GSettings layout/theme configuration → isolated ModuleManager modules → lifecycle scopes for signals, timers, chrome actors, and keybindings.

Modules start in isolated lifecycle scopes. A failed module is cleaned up and logged as structured JSON while other modules continue. Teardown runs in reverse order and attempts all cleanup actions.

Seven built-in presets provide light and dark palettes. The theme validator checks declarative JSON, contrast, bounded dimensions, safe font names, shadow choices, and component-specific overrides. Imported values are never evaluated as code or CSS. ThemeEngine restores existing actor styles when disabled. Layout preferences remain separate from visual themes.

Adaptive accent is opt-in. It watches GNOME wallpaper URI and color-scheme settings, decodes local images with GdkPixbuf at 40×40 only when those settings change, and does not poll or download remote images. Reduced motion follows GNOME's enable-animations preference. Application launching uses GNOME Shell's existing integration; future session-bus features should use GIO D-Bus APIs without a permanent service.

SVG assets are original geometric Aura artwork. The dock shares GNOME's AppSystem and favorites store and renders on one selected monitor; its intelligent hide is an event-driven focused-window edge overlap rule. The panel styles GNOME's existing top-panel actor and adds optional Aura-owned workspace and Overview menu indicators through `Main.panel.addToStatusArea()`. It leaves the native clock and system status items intact. Only Aura-owned panel items are reorderable. Shell 51 exposes no supported extension API for moving the native panel or changing its clock format. Future modules should use their own lifecycle scope, schema values, validated theme tokens, and version adapter for Shell-sensitive calls.
