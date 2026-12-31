import St from 'gi://St';
import Clutter from 'gi://Clutter';
import Meta from 'gi://Meta';
import Gio from 'gi://Gio';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {DEFAULT_CANVAS, validateCanvas, validateContext, validateEdge, validateFlow, makeSnapshot, validateSnapshot} from '../core/innovations-model.js';
import * as Shell51 from '../compat/shell51.js';
import {findSpacesProfile} from '../core/spaces-model.js';
import {Lifecycle} from '../core/lifecycle.js';

const safeConfig = settings => {
    const values = {};
    for (const key of settings.list_keys()) {
        if (key === 'safe-last-good') continue;
        const value = settings.get_value(key).deep_unpack();
        if (['string', 'boolean', 'number'].includes(typeof value) || Array.isArray(value)) values[key] = value;
    }
    return values;
};

export class AuraCanvas {
    constructor(lifecycle, theme, settings) {
        this._lifecycle = lifecycle; this._theme = theme; this._settings = settings; this._renderScope = null;
        lifecycle.add(() => this._renderScope?.dispose());
        Shell51.addKeybinding(lifecycle, settings, 'canvas-shortcut', () => this._toggle());
        lifecycle.add(() => this._root?.destroy());
        this._root = new St.BoxLayout({vertical: true, style_class: 'aura-canvas', visible: false, reactive: true,
            x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER});
        theme.styleCommand(this._root, {});
        lifecycle.add(() => theme.reset(this._root));
        const title = new St.Label({text: 'Aura Canvas · Layout Preview', style_class: 'aura-canvas-title'});
        this._root.add_child(title);
        this._cards = new St.BoxLayout({style_class: 'aura-canvas-cards'}); this._root.add_child(this._cards);
        const close = new St.Button({label: 'Close', can_focus: true}); lifecycle.connect(close, 'clicked', () => this._toggle(false)); this._root.add_child(close);
        lifecycle.connect(this._root, 'key-press-event', (_actor, event) => {
            if (event.get_key_symbol() === Clutter.KEY_Escape) { this._toggle(false); return Clutter.EVENT_STOP; }
            return Clutter.EVENT_PROPAGATE;
        });
        Main.uiGroup.add_child(this._root); lifecycle.add(() => Main.uiGroup.remove_child(this._root));
        lifecycle.connect(settings, 'changed::canvas-layout', () => this._render());
        this._render();
    }
    _toggle(force) { this._root.visible = force ?? !this._root.visible; }
    _render() {
        this._renderScope?.dispose();
        this._renderScope = new Lifecycle();
        this._cards.destroy_all_children();
        const parsed = validateCanvas(this._settings.get_string('canvas-layout'));
        const ids = parsed.valid ? parsed.value.components : DEFAULT_CANVAS.components;
        ids.forEach((id, index) => {
            const card = new St.BoxLayout({vertical: true, style_class: 'aura-canvas-card'});
            this._theme.styleWidget(card, {});
            this._renderScope.add(() => this._theme.reset(card));
            card.add_child(new St.Label({text: id.replaceAll('-', ' ').replace(/\b\w/g, c => c.toUpperCase())}));
            const controls = new St.BoxLayout();
            for (const [label, delta] of [['←', -1], ['→', 1]]) {
                const button = new St.Button({label, can_focus: true, accessible_name: `${delta < 0 ? 'Move earlier' : 'Move later'} ${id}`});
                button.reactive = (index + delta >= 0 && index + delta < ids.length);
                this._renderScope.connect(button, 'clicked', () => {
                    const next = [...ids]; const target = index + delta; [next[index], next[target]] = [next[target], next[index]];
                    this._settings.set_string('canvas-layout', JSON.stringify({version: 1, components: next}));
                }); controls.add_child(button);
            }
            card.add_child(controls); this._cards.add_child(card);
        });
    }
}

export class AuraFocus {
    constructor(lifecycle, settings, focusTimer) {
        this._settings = settings; this._timer = focusTimer;
        Shell51.addKeybinding(lifecycle, settings, 'focus-shortcut', () => this.toggle());
    }
    toggle() {
        if (this._timer.remaining > 0) this._timer.stop();
        else this._timer.start(this._settings.get_int('focus-duration'));
    }
}

/** Single owner for banner suppression, shared by Focus and Control Center. */
export class AuraFocusNotifications {
    constructor(lifecycle, settings) {
        const notifications = new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'});
        let previousMode = settings.get_boolean('control-center-focus-mode');
        if (previousMode) notifications.set_boolean('show-banners', false);
        lifecycle.add(() => {
            if (settings.get_boolean('control-center-focus-mode'))
                notifications.set_boolean('show-banners', settings.get_boolean('control-center-focus-restore-banners'));
        });
        lifecycle.connect(settings, 'changed::control-center-focus-mode', () => {
            const active = settings.get_boolean('control-center-focus-mode');
            if (active && !previousMode) {
                settings.set_boolean('control-center-focus-restore-banners', notifications.get_boolean('show-banners'));
                notifications.set_boolean('show-banners', false);
            } else if (!active && previousMode) {
                notifications.set_boolean('show-banners', settings.get_boolean('control-center-focus-restore-banners'));
            }
            previousMode = active;
        });
        lifecycle.connect(notifications, 'changed::show-banners', () => {
            if (settings.get_boolean('control-center-focus-mode') && notifications.get_boolean('show-banners'))
                notifications.set_boolean('show-banners', false);
        });
    }
}

export class AuraContext {
    constructor(lifecycle, settings) {
        this._settings = settings;
        this._apply = () => this._evaluate();
        Shell51.connectFocusChanges(lifecycle, this._apply);
        Shell51.connectWorkspaceChanges(lifecycle, this._apply);
    }
    _evaluate() {
        if (!this._settings.get_boolean('context-auto-switch')) return;
        const parsed = validateContext(this._settings.get_string('context-rules'));
        if (!parsed.valid) return;
        const window = Shell51.focusedWindow();
        if (!window || !Shell51.isNormalWindow(window)) return;
        const appId = Shell51.windowApplicationId(window), workspace = window.get_workspace().index() + 1;
        const rule = parsed.value.rules.find(item => (!item.appId || item.appId === appId) &&
            (!item.workspace || item.workspace === workspace));
        const profile = rule && findSpacesProfile(this._settings.get_string('spaces-profiles'), rule.profile);
        if (profile && this._settings.get_string('spaces-active-profile') !== rule.profile)
            this._settings.set_string('spaces-active-profile', rule.profile);
    }
}

export class AuraEdge {
    constructor(lifecycle, theme, settings) {
        this._lifecycle = lifecycle; this._theme = theme; this._settings = settings; this._panel = null;
        this._renderScope = null;
        lifecycle.add(() => this._renderScope?.dispose());
        Shell51.addKeybinding(lifecycle, settings, 'edge-shortcut', () => this._panel.visible ? this._hide() : this._show());
        const sensor = new St.Widget({reactive: true, track_hover: true, width: 4, style_class: 'aura-edge-sensor'});
        Shell51.addChrome(lifecycle, sensor, {affectsInputRegion: true});
        lifecycle.connect(sensor, 'notify::hover', () => { if (sensor.hover) this._show(); });
        this._sensor = sensor; lifecycle.add(() => this._panel?.destroy());
        lifecycle.connect(settings, 'changed::edge-config', () => { this._place(); this._render(); });
        lifecycle.connect(settings, 'changed::edge-enabled', () => this._hide());
        Shell51.connectMonitorChanges(lifecycle, () => this._place());
        this._build(); this._place();
    }
    _build() {
        this._panel = new St.BoxLayout({vertical: true, style_class: 'aura-edge-panel', visible: false, reactive: true, track_hover: true});
        this._theme.styleCommand(this._panel, {});
        this._lifecycle.add(() => this._theme.reset(this._panel));
        Main.uiGroup.add_child(this._panel);
        this._render();
        this._lifecycle.connect(this._panel, 'notify::hover', () => { if (!this._panel.hover) this._hide(); });
        this._lifecycle.connect(this._panel, 'key-press-event', (_actor, event) => {
            if (event.get_key_symbol() === Clutter.KEY_Escape) { this._hide(); return Clutter.EVENT_STOP; }
            return Clutter.EVENT_PROPAGATE;
        });
    }
    _place() {
        const monitor = Shell51.primaryMonitor(), left = validateEdge(this._settings.get_string('edge-config')).value?.edge !== 'right';
        this._sensor.set_position(left ? monitor.x : monitor.x + monitor.width - 4, monitor.y);
        this._sensor.set_size(4, monitor.height);
        this._panel.set_position(left ? monitor.x : monitor.x + monitor.width - 250, monitor.y + Math.round(monitor.height * 0.25));
    }
    _show() { this._panel.visible = true; this._panel.grab_key_focus(); }
    _hide() { if (this._panel) this._panel.visible = false; }
    _render() {
        this._renderScope?.dispose();
        this._renderScope = new Lifecycle();
        this._panel.destroy_all_children();
        const parsed = validateEdge(this._settings.get_string('edge-config'));
        if (!parsed.valid) return;
        for (const item of parsed.value.shortcuts) {
            const button = new St.Button({label: item.label, can_focus: true});
            this._renderScope.connect(button, 'clicked', () => { Shell51.appSystem().lookup_app(item.appId)?.activate(); this._hide(); });
            this._panel.add_child(button);
        }
    }
}

export class AuraFlow {
    constructor(lifecycle, settings, focusTimer) {
        this._settings = settings; this._timer = focusTimer; this._handled = new Set();
        Shell51.connectFocusChanges(lifecycle, () => this._fire('window-focused'));
        Shell51.connectWorkspaceChanges(lifecycle, () => this._fire('workspace-changed'));
        lifecycle.connect(settings, 'changed::command-focus-deadline', () => {
            if (!settings.get_string('command-focus-deadline')) this._fire('focus-ended');
        });
    }
    _fire(trigger) {
        const parsed = validateFlow(this._settings.get_string('flow-rules')); if (!parsed.valid) return;
        const win = Shell51.focusedWindow();
        const appId = win ? Shell51.windowApplicationId(win) : '';
        const workspace = trigger === 'workspace-changed' ? Shell51.workspaceState().index :
            win ? win.get_workspace().index() + 1 : Shell51.workspaceState().index;
        for (const rule of parsed.value.rules) {
            if (rule.when !== trigger || (rule.appId && rule.appId !== appId) || (rule.workspace && rule.workspace !== workspace)) continue;
            const key = `${trigger}:${appId}:${workspace}:${rule.action}:${rule.value}`;
            if (this._handled.has(key)) continue; this._handled.add(key);
            switch (rule.action) {
            case 'apply-profile':
                if (findSpacesProfile(this._settings.get_string('spaces-profiles'), rule.value))
                    this._settings.set_string('spaces-active-profile', rule.value);
                break;
            case 'start-focus': this._timer.start(rule.value); break;
            case 'stop-focus': this._timer.stop(); break;
            case 'set-theme': this._settings.set_string('theme-preset', rule.value); break;
            }
        }
        if (this._handled.size > 256) this._handled.clear();
    }
}

export class AuraSafe {
    constructor(lifecycle, settings, validateCurrent) {
        this._settings = settings; this._validateCurrent = validateCurrent;
        const save = () => {
            if (!settings.get_boolean('safe-enabled') || !validateCurrent()) return;
            try {
                const values = safeConfig(settings);
                const current = validateSnapshot(settings.get_string('safe-last-good'));
                if (current.valid && JSON.stringify(current.value.values) === JSON.stringify(values)) return;
                settings.set_string('safe-last-good', makeSnapshot(values));
            } catch (_) {}
        };
        lifecycle.connect(settings, 'changed', (_settings, key) => { if (key !== 'safe-last-good') save(); });
        save();
    }
}

export class AuraMorph {
    constructor(lifecycle, duration, enabled) {
        if (!enabled || duration === 0) return;
        const actors = [];
        const visit = actor => {
            if (!actor) return;
            if (String(actor.style_class ?? '').split(' ').some(name => name.startsWith('aura-')) && actor.visible) {
                actors.push([actor, actor.opacity]); actor.opacity = 0;
                actor.ease({opacity: actors.at(-1)[1], duration, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
            }
            for (const child of actor.get_children?.() ?? []) visit(child);
        };
        visit(global.stage);
        lifecycle.add(() => { for (const [actor, opacity] of actors) { try { actor.remove_all_transitions(); actor.opacity = opacity; } catch (_) {} } });
    }
}

export function restoreSnapshot(settings) {
    const parsed = validateSnapshot(settings.get_string('safe-last-good'));
    if (!parsed.valid) return false;
    settings.delay();
    try {
        for (const [key, value] of Object.entries(parsed.value.values)) {
            if (!settings.list_keys().includes(key)) continue;
            const type = settings.get_value(key).get_type_string();
            if (type === 'b' && typeof value === 'boolean') settings.set_boolean(key, value);
            else if (type === 'i' && Number.isInteger(value)) settings.set_int(key, value);
            else if (type === 's' && typeof value === 'string') settings.set_string(key, value);
            else if (type === 'as' && Array.isArray(value) && value.every(v => typeof v === 'string')) settings.set_strv(key, value);
        }
        settings.apply(); return true;
    } catch (error) { settings.revert(); throw error; }
}
