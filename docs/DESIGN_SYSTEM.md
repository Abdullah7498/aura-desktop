# Aura Signature design system

Aura uses native Shell actors and one validated `ThemeEngine`. A theme document supplies light/dark accent, background, foreground, border, opacity, radius, border width, shadow, font family/size/weight, spacing, gap, icon size and motion duration. Component overrides cover Dock, Panel, Popover, Island, Control Center and Widgets. Imported JSON is declarative and validated before style generation. Layout settings remain separate.

## Tokens and hierarchy

| Role | Rule |
| --- | --- |
| Surface | Use the resolved component background and opacity; no image or blur dependency. |
| Foreground | Require at least 4.5:1 contrast on opaque and black/white composited translucent surfaces. |
| Accent | Use for restrained emphasis and running state; never as the only status cue. |
| Border | 0–3 px validated token; the default is a subtle 1 px line. |
| Radius | 0–40 px component token; attached Panel corners are square, floating Panel corners are rounded. |
| Type | Native Adwaita Sans at 13 px and weight 500 by default; title and value hierarchy use weight and size, not all caps. |
| Spacing | Validated 0–32 px component value; the default 8 px unit drives container padding and Dock margins. |
| Motion | Lite 70 ms, Balanced 160 ms, Ultra 260 ms before explicit overrides. Reduced motion forces zero. |

The extension stylesheet scopes interaction states under `aura-` classes. It supplies consistent hover, selected and focus treatments plus static structural gaps; dynamic palette colors, typography and surface values remain in `ThemeEngine`. GNOME Shell 51 loads `stylesheet.css` with the extension and unloads it on disable. CSS uses no external URLs or imports.

## Component states

Dock: one floating or attached surface, aligned icon stacks, persistent running indicator, shared delayed tooltip, hover border, pressed feedback and keyboard focus. Island: compact title and icon, expanded activity rows, bounded text with ellipsis, explicit media controls, optional timer controls. Control Center: grouped rows and named button states. Command: categorized results, a selected row, keyboard focus and a concise empty state. Studio uses native Libadwaita navigation and color controls with rounded light/dark preset swatches.

Animations are event-driven. Island uses the resolved performance/theme duration at its default speed and honors an explicit Island speed setting; GNOME reduced motion always forces zero. Theme-global and component-specific motion values now survive performance resolution. No continuous effect, real-time blur or additional service is introduced.
