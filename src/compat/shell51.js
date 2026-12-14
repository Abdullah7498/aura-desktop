import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Main from 'resource:///org/gnome/shell/ui/main.js';
import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import St from 'gi://St';
import * as ShellVolume from 'resource:///org/gnome/shell/ui/status/volume.js';
import * as ShellRfkill from 'resource:///org/gnome/shell/ui/status/rfkill.js';
import * as Screenshot from 'resource:///org/gnome/shell/ui/screenshot.js';
import {Slider as ShellSlider} from 'resource:///org/gnome/shell/ui/slider.js';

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

export function monitorAt(index) {
    const monitors = Main.layoutManager.monitors;
    if (index >= 0 && index < monitors.length)
        return monitors[index];
    return Main.layoutManager.primaryMonitor;
}

export function activateApp(app) {
    const window = app.get_windows()[0];
    if (window)
        app.activate_window(window, global.get_current_time());
    else
        app.activate();
}

export function favorites() {
    return AppFavorites.getAppFavorites();
}

export function createAppContextMenu(button, app, actions) {
    const menu = new PopupMenu.PopupMenu(button, 0.5, St.Side.TOP);
    Main.uiGroup.add_child(menu.actor);
    menu.actor.hide();
    const addItem = (label, callback) => {
        const item = new PopupMenu.PopupBaseMenuItem();
        item.add_child(new St.Label({text: label, x_expand: true}));
        item.connect('activate', () => {
            menu.close();
            callback();
        });
        menu.addMenuItem(item);
    };
    addItem(`Open ${app.get_name()}`, actions.activate);
    if (app.can_open_new_window())
        addItem('Launch New Window', () => app.open_new_window(-1));
    addItem(actions.isFavorite ? 'Unpin from Dock' : 'Pin to Dock', actions.toggleFavorite);
    if (app.get_windows().length > 0)
        addItem('Quit', () => app.request_quit());
    return menu;
}

export function addPanelIndicator(lifecycle, role, indicator, position, box = 'left') {
    Main.panel.addToStatusArea(role, indicator, position, box);
    lifecycle.add(() => indicator.destroy());
    return indicator;
}

export function panelButton(name) {
    return new PanelMenu.Button(0, name, false);
}

export function addPanelMenuItem(indicator, label, callback) {
    const item = new PopupMenu.PopupBaseMenuItem();
    item.add_child(new St.Label({text: label, x_expand: true}));
    item.connect('activate', callback);
    indicator.menu.addMenuItem(item);
    return item;
}

export function connectWorkspaceChanges(lifecycle, callback) {
    const manager = global.workspace_manager;
    lifecycle.connect(manager, 'active-workspace-changed', callback);
    lifecycle.connect(manager, 'notify::n-workspaces', callback);
}

export function showApplications() {
    Main.overview.showApps();
}

export function workspaceState() {
    const manager = global.workspace_manager;
    return {index: manager.get_active_workspace_index() + 1, count: manager.get_n_workspaces(), manager};
}

export function activateWorkspace(index) {
    const manager = global.workspace_manager;
    manager.get_workspace_by_index(index)?.activate(global.get_current_time());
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

/** Reuse GNOME Shell's singleton mixer rather than creating another audio client. */
export function volumeMixerControl() {
    return ShellVolume.getMixerControl();
}

export function brightnessManager() {
    return Main.brightnessManager;
}

export function screenRecordingUI() {
    return Main.screenshotUI;
}

export function messageTray() {
    return Main.messageTray;
}

export function isScreenLocked() {
    return Main.screenShield?.locked ?? false;
}

export function screenShield() {
    return Main.screenShield;
}

export function nightLightSupported() {
    return global.backend.get_monitor_manager().night_light_supported;
}

export function rfkillManager() {
    return ShellRfkill.getRfkillManager();
}

export function openSystemQuickSettings() {
    Main.panel.statusArea.quickSettings?.menu?.open();
}

export function showScreenRecordingUI() {
    Screenshot.showScreenRecordingUI();
}

export function createSlider(value = 0) {
    return new ShellSlider(value);
}
