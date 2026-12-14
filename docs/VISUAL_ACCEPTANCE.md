# Fedora visual acceptance — GNOME Shell 51.1 Wayland

Run in the separate test account described in [LOCAL_TESTING.md](LOCAL_TESTING.md). Record GNOME/GJS versions, display scaling, monitor arrangement and observed journal errors. Do not mark a visual item passed from a Cloud syntax result or static preview.

1. Open each preset in both light and dark appearances. Check surface contrast on dark and bright wallpapers, text hierarchy, rounded floating Panel, and attached Panel corners. Confirm component color, radius, spacing and motion overrides change the corresponding surface.
2. Test Dock at top, bottom, left and right. Check alignment, tooltip placement near each screen edge, running indicators, hover/pressed/focus states, context menu placement, icon magnification and hide/show. Repeat after changing icon size and spacing.
3. Inspect the native Panel clock, system status and Aura indicators at 100% and fractional scaling. Confirm native menu interaction and no clipping.
4. Open Island compact and expanded with long MPRIS metadata, multiple activities, timer, battery and a generic notification. Check ellipsis, icon alignment, controls and lock-screen privacy. Artwork is unavailable in this alpha.
5. Open Control Center in compact/expanded modes. Check row grouping, button state/focus, slider alignment, menu width and missing-hardware states.
6. Use Command entirely by keyboard. Check category hierarchy, selected row, focus ring, long title truncation, empty state, calculator result and primary-monitor placement.
7. In Studio, check rounded light/dark swatches, page navigation, resizing to a small display, color controls, error text, reset, import/export and Canvas preview descriptions.
8. Turn off GNOME animations; confirm Dock, Island, Command, Control Center and Morph transitions stop. Repeat in Lite mode. Observe animation smoothness without claiming FPS from the CPU proxy.
9. Disable Aura and verify all Aura CSS, actors and native panel styling are removed. Repeat an enable/disable cycle and inspect the journal for errors.

Attach real screenshots only after capturing them on the target session. No running desktop screenshot was produced in Cloud.
