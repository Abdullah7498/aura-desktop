/** Mutter 51 Meta.Window maximize API; keep the call signatures testable without GJS. */
export function windowIsMaximized(window) {
    return !!window && window.is_maximized();
}

export function setWindowMaximized(window, maximized) {
    if (maximized) window.maximize();
    else window.unmaximize();
}
