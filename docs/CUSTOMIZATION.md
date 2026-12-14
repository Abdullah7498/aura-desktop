# Customization

Open **Aura Studio** with `gnome-extensions prefs aura-desktop@auradesktop.local`.

- **Appearance / Themes / Colors** select one of seven Aura presets and edit validated declarative theme values. Import/export theme JSON from the Themes page.
- **Dock / Panel / Widgets / Snap / Spaces** configure placement, appearance, supported shortcuts, widget layout, window snapping, and declarative workspace profiles.
- **Innovations** enables Canvas, Context, Focus, Edge, Flow, Morph, and Safe. Each has an independent switch; Focus/Edge/Canvas shortcuts are configurable. Context automatic switching and Snap auto placement are opt-in.
- **Profiles** save, restore, undo, and redo supported GSettings configuration.

Imported JSON is validated against allowlisted fields and values. Aura does not evaluate theme code, CSS, shell commands, or automation scripts. User-defined Command actions are separately authorized and limited to installed application IDs.

For the exact fields and local interaction checks, see `docs/LOCAL_TESTING.md` and `docs/ARCHITECTURE.md`.
