import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Main from 'resource:///org/gnome/shell/ui/main.js';
import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';

/**
 * GNOME Shell 51 integration seam. Keep Shell UI imports and version-sensitive
 * entry points here; verified against upstream tag 51.1.
 */
export const SHELL_API_TARGET = '51.x';

export const timeoutSource = Object.freeze({
    set_timeout(callback, milliseconds) {
        const id = GLib.timeout_add_once(GLib.PRIORITY_DEFAULT, milliseconds, callback);
        GLib.Source.set_name_by_id(id, '[Aura Desktop] one-shot timer');
        return id;
    },
    clear_timeout(id) {
        if (id)
            GLib.source_remove(id);
    },
});

export function addChrome(lifecycle, actor, options = {}) {
    return lifecycle.addChrome(Main.layoutManager, actor, options);
}

export function primaryMonitor() {
    return Main.layoutManager.primaryMonitor;
}

export function connectMonitorChanges(lifecycle, callback) {
    return lifecycle.connect(Main.layoutManager, 'monitors-changed', callback);
}

export function connectFocusChanges(lifecycle, callback) {
    return lifecycle.connect(global.display, 'notify::focus-window', callback);
}

export function appSystem() {
    return Shell.AppSystem.get_default();
}

export function connectAppStateChanges(lifecycle, callback) {
    return lifecycle.connect(appSystem(), 'app-state-changed', callback);
}

export function connectFavoriteChanges(lifecycle, callback) {
    return lifecycle.connect(AppFavorites.getAppFavorites(), 'changed', callback);
}

export function addKeybinding(lifecycle, settings, name, callback, modes = Shell.ActionMode.NORMAL) {
    lifecycle.addKeybinding(Main.wm, name, settings, Meta.KeyBindingFlags.NONE, modes, callback);
}

export function topPanel() {
    return Main.panel;
}

export function desktopInterfaceSettings() {
    return new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
}

export function systemColorScheme(settings) {
    return settings.get_string('color-scheme') === 'prefer-dark' ? 'dark' : 'light';
}

export function reducedMotion(settings) {
    return !settings.get_boolean('enable-animations');
}
