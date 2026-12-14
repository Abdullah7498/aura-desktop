// These values are consumed by their owners through GSettings change signals.
// Validate them on change, but do not tear down unrelated Shell modules.
const LIVE_KEYS = new Set([
    'canvas-layout', 'command-focus-deadline', 'control-center-focus-mode',
    'edge-config', 'focus-hide-widgets', 'spaces-active-profile',
    'spaces-profiles', 'widget-notes',
]);

export function refreshAction(key) {
    if (key === 'safe-last-good') return 'none';
    return LIVE_KEYS.has(key) ? 'validate' : 'restart';
}

export function focusNotificationRequired({controlCenterEnabled, commandEnabled, focusEnabled, focusMode}) {
    return controlCenterEnabled || commandEnabled || focusEnabled || focusMode;
}
