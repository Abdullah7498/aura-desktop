import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import St from 'gi://St';
import * as ShellVolume from 'resource:///org/gnome/shell/ui/status/volume.js';
import * as ShellRfkill from 'resource:///org/gnome/shell/ui/status/rfkill.js';
import * as Screenshot from 'resource:///org/gnome/shell/ui/screenshot.js';
import {Slider as ShellSlider} from 'resource:///org/gnome/shell/ui/slider.js';
import {spawn as shellSpawn} from 'resource:///org/gnome/shell/misc/util.js';
import {windowIsMaximized, setWindowMaximized} from '../core/window-operations.js';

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

export function workAreaForWindow(window) {
    const monitor = Math.max(0, window.get_monitor());
    const workspace = window.get_workspace() ?? global.workspace_manager.get_active_workspace();
    return workspace.get_work_area_for_monitor(monitor);
}

export function moveResizeWindow(window, rect) {
    if (!window || !isNormalWindow(window) || window.is_fullscreen()) return false;
    if (windowIsMaximized(window))
        setWindowMaximized(window, false);
    if (!window.allows_move() || !window.allows_resize()) return false;
    window.move_resize_frame(true, Math.round(rect.x), Math.round(rect.y),
        Math.max(1, Math.round(rect.width)), Math.max(1, Math.round(rect.height)));
    return true;
}

export function connectWindowCreated(lifecycle, callback) {
    lifecycle.connect(global.display, 'window-created', callback);
}

export function isNormalWindow(window) {
    return window?.get_window_type() === Meta.WindowType.NORMAL;
}

export function isWindowMaximized(window) {
    return windowIsMaximized(window);
}

export function normalWindows() {
    return global.get_window_actors().map(actor => actor.meta_window).filter(isNormalWindow);
}

export function windowApplicationId(window) {
    for (const app of appSystem().get_running()) {
        if (app.get_windows().includes(window)) return app.get_id();
    }
    return '';
}

export function moveWindowToWorkspace(window, index) {
    const workspace = global.workspace_manager.get_workspace_by_index(index);
    if (window && workspace) window.change_workspace(workspace);
}

export function connectMonitorChanges(lifecycle, callback) {
    return lifecycle.connect(Main.layoutManager, 'monitors-changed', callback);
}

export function connectOverviewVisibility(lifecycle, callback) {
    lifecycle.connect(Main.overview, 'showing', () => callback(true));
    lifecycle.connect(Main.overview, 'hiding', () => callback(false));
}

export function overviewVisible() {
    return Main.overview.visible;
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

export function searchApplications(query) {
    return Shell.AppSystem.search(query);
}

export function runningWindows() {
    return global.get_window_actors().map(actor => actor.meta_window).filter(window =>
        window && !window.is_skip_taskbar() && window.get_title());
}

export function activateWindow(window) {
    window.activate(global.get_current_time());
}

export function focusedWindow() {
    return global.display.focus_window;
}

export function setWindowAction(window, action) {
    if (!window) return;
    if (action === 'minimize') window.minimize();
    else if (action === 'maximize') setWindowMaximized(window, true);
    else if (action === 'unmaximize') setWindowMaximized(window, false);
    else if (action === 'close') window.delete(global.get_current_time());
}

export function openSettingsPanel(panel) {
    const supported = new Set(['wifi', 'network', 'bluetooth', 'display', 'sound', 'keyboard', 'mouse', 'power', 'privacy', 'background', 'appearance', 'multitasking']);
    if (!supported.has(panel)) return false;
    shellSpawn(['gnome-control-center', panel]);
    return true;
}

export function openUri(uri) {
    Gio.app_info_launch_default_for_uri(uri, global.create_app_launch_context(0, -1));
}

/** Load GNOME's configured remote providers only when the palette requests file search. */
export async function searchSystemProviders(terms, cancellable) {
    const RemoteSearch = await import('resource:///org/gnome/shell/ui/remoteSearch.js');
    const ParentalControlsManager = await import('resource:///org/gnome/shell/misc/parentalControlsManager.js');
    const settings = new Gio.Settings({schema_id: 'org.gnome.desktop.search-providers'});
    const parentalControls = ParentalControlsManager.getDefault();
    const providers = RemoteSearch.loadRemoteSearchProviders(settings).filter(provider =>
        !provider.appInfo || parentalControls.shouldShowApp(provider.appInfo));
    const batches = await Promise.all(providers.map(async provider => {
        try {
            const ids = await provider.getInitialResultSet(terms, cancellable);
            const metas = await provider.getResultMetas(ids.slice(0, 5), cancellable);
            return metas.map(meta => ({provider, meta}));
        } catch (_) { return []; }
    }));
    return batches.flat();
}
