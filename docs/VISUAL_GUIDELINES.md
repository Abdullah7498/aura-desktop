# Visual guidelines

- Keep a clear hierarchy: one emphasized title, secondary detail, and concise action labels. Truncate long activity and command text with ellipsis while retaining full accessible names where available.
- Use 8 px as the base spacing unit. Use a 4 px inset for compact Dock items, 10–12 px for interactive rows, and 20 px for empty states. Reserve accent color for meaningful emphasis.
- Make hover, selected, pressed and keyboard focus states visibly different. Focus must remain visible on light and dark surfaces and at fractional scaling. Test touch targets with the intended monitor scale.
- Keep GNOME’s native top panel objects functional. Aura may style the clock typography but does not relocate or replace it.
- Keep notifications generic in Island and hide the whole Island while the screen is locked. MPRIS artwork is not displayed in this alpha; no remote art URL is fetched. Provider-specific symbolic icons identify activity types.
- Respect GNOME reduced motion, Lite mode and the selected component duration. Do not add idle animation or blur. Hover tooltips wait briefly and disappear when the Dock rerenders or the extension disables.
- Treat Studio’s Canvas as an ordering preview. Use Libadwaita controls and explicit unavailable descriptions for unsupported operations.

These are implementation rules, not screenshots or a claim of target visual quality. Confirm them with the Fedora checklist.
