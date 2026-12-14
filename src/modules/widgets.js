import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';
import {Lifecycle} from '../core/lifecycle.js';
import {DEFAULT_WIDGET_LAYOUT, validateWidgetLayout, widgetTickInterval} from '../core/widgets-model.js';
import * as Shell51 from '../compat/shell51.js';

const TITLES = Object.freeze({clock: 'Clock', calendar: 'Calendar', battery: 'Battery', cpu: 'CPU',
    memory: 'Memory', media: 'Media', notes: 'Notes', focus: 'Focus'});
const clone = value => JSON.parse(JSON.stringify(value));

/** Desktop widgets with one shared, visibility-aware source for CPU and memory reads. */
export class AuraWidgets {
    constructor(lifecycle, theme, config, settings) {
        this._lifecycle = lifecycle; this._theme = theme; this._config = config; this._settings = settings;
        this._widgets = new Map(); this._editMode = false;
        this._widgetScopes = new Map();
        this._calendarDate = new Date(); this._resourceSource = 0; this._clockSource = 0;
        this._lastDateStamp = new Date().toDateString();
        this._lastCpu = null; this._lastResourceAt = 0; this._cpu = null; this._memory = null;
        this._battery = null; this._mpris = null; this._proxyCancel = new Gio.Cancellable();
        this._root = new St.Widget({layout_manager: new Clutter.FixedLayout(), reactive: false,
            can_focus: false, name: 'aura-widgets'});
        this._root.set_size(global.stage.width, global.stage.height);
        Shell51.addChrome(lifecycle, this._root);
        lifecycle.add(() => this._theme.reset(this._root));
        Shell51.addKeybinding(lifecycle, settings, 'widget-edit-shortcut', () => this._setEditMode(!this._editMode));
        this._overviewShown = Shell51.overviewVisible();
        const syncVisibility = showing => {
            if (typeof showing === 'boolean') this._overviewShown = showing;
            this._root.visible = !this._overviewShown && !Shell51.isScreenLocked() &&
                !(this._settings.get_boolean('focus-hide-widgets') && this._settings.get_boolean('control-center-focus-mode'));
            this._syncSources();
        };
        Shell51.connectOverviewVisibility(lifecycle, syncVisibility);
        lifecycle.connect(Shell51.screenShield(), 'locked-changed', syncVisibility);
        Shell51.connectMonitorChanges(lifecycle, () => {
            this._root.set_size(global.stage.width, global.stage.height);
            this._positionAll();
        });
        lifecycle.connect(settings, 'changed::widget-notes', () => this._refresh('notes'));
        lifecycle.connect(settings, 'changed::control-center-focus-mode', () => this._refresh('focus'));
        lifecycle.connect(settings, 'changed::focus-hide-widgets', syncVisibility);
        syncVisibility();
        lifecycle.add(() => {
            this._proxyCancel.cancel();
            if (this._resourceSource) GLib.source_remove(this._resourceSource);
            if (this._clockSource) GLib.source_remove(this._clockSource);
            this._resourceSource = this._clockSource = 0;
            this._mediaScope?.dispose();
            for (const scope of this._widgetScopes.values()) scope.dispose();
            this._widgetScopes.clear();
        });
        this._build();
        if (config.widgetIds.includes('battery')) this._watchBattery(lifecycle);
        if (config.widgetIds.includes('media')) this._watchMedia(lifecycle);
        this._syncSources();
    }

    _layout() {
        const parsed = validateWidgetLayout(this._config.widgetLayout);
        return {...clone(DEFAULT_WIDGET_LAYOUT), ...(parsed.value?.widgets ?? {})};
    }

    _build() {
        this._root.destroy_all_children();
        this._widgets.clear();
        this._layoutMap = this._layout();
        for (const id of this._config.widgetIds) {
            const card = new St.BoxLayout({vertical: true, reactive: false, can_focus: false,
                style_class: `aura-widget aura-widget-${id}`});
            const header = new St.BoxLayout({x_expand: true, style_class: 'aura-widget-header'});
            const title = new St.Label({text: TITLES[id], x_expand: true, style_class: 'aura-widget-title'});
            header.add_child(title);
            const move = new St.Button({label: 'Move', accessible_name: `Move ${TITLES[id]} widget`,
                can_focus: true, style_class: 'aura-widget-move'});
            move.visible = this._editMode;
            header.add_child(move);
            card.add_child(header);
            const body = new St.BoxLayout({vertical: true, x_expand: true, y_expand: true,
                style_class: 'aura-widget-body'});
            card.add_child(body);
            const resize = new St.Button({label: '↘', accessible_name: `Resize ${TITLES[id]} widget`,
                can_focus: true, x_align: Clutter.ActorAlign.END, style_class: 'aura-widget-resize'});
            resize.visible = this._editMode;
            card.add_child(resize);
            this._root.add_child(card);
            this._widgets.set(id, {card, header, body, title, move, resize});
            this._theme.styleWidget(card, {widgetOpacity: this._config.widgetOpacity,
                widgetCornerRadius: this._config.widgetCornerRadius});
            this._attachDrag(id, move, false);
            this._attachDrag(id, resize, true);
            this._renderWidget(id);
        }
        this._positionAll();
    }

    _attachDrag(id, handle, resizing) {
        const action = new Clutter.DragAction();
        let start = null, offsetX = 0, offsetY = 0;
        this._lifecycle.connect(action, 'drag-begin', () => {
            if (!this._editMode) return;
            const widget = this._layoutMap[id];
            start = {...widget};
            offsetX = offsetY = 0;
        });
        this._lifecycle.connect(action, 'drag-motion', (_action, actor, dx, dy) => {
            if (!this._editMode || !start) return;
            const monitor = Shell51.primaryMonitor();
            offsetX += dx; offsetY += dy;
            const rect = resizing ? {
                ...start,
                width: Math.max(140, Math.min(640, start.width + Math.round(offsetX))),
                height: Math.max(70, Math.min(640, start.height + Math.round(offsetY))),
            } : {
                ...start,
                x: Math.max(0, Math.min(1, start.x + offsetX / Math.max(1, monitor.width))),
                y: Math.max(0, Math.min(1, start.y + offsetY / Math.max(1, monitor.height))),
            };
            this._layoutMap[id] = rect;
            this._position(id);
        });
        this._lifecycle.connect(action, 'drag-end', () => {
            if (!this._editMode || !start) return;
            start = null;
            this._settings.set_string('widget-layout', JSON.stringify({version: 1, widgets: this._layoutMap}));
        });
        handle.add_action(action);
        this._lifecycle.add(() => handle.remove_action(action));
    }

    _setEditMode(value) {
        this._editMode = value;
        for (const widget of this._widgets.values()) {
            widget.move.visible = value; widget.resize.visible = value;
            widget.card.reactive = value; widget.card.can_focus = value;
            if (value) widget.card.add_style_class_name('editing');
            else widget.card.remove_style_class_name('editing');
        }
    }

    _positionAll() {
        for (const id of this._widgets.keys()) this._position(id);
    }

    _position(id) {
        const actor = this._widgets.get(id)?.card;
        const monitor = Shell51.primaryMonitor();
        const rect = this._layoutMap[id];
        if (!actor || !monitor || !rect) return;
        const width = Math.min(rect.width, monitor.width);
        const height = Math.min(rect.height, monitor.height);
        const x = Math.max(monitor.x, Math.min(monitor.x + monitor.width - width,
            monitor.x + Math.round(rect.x * monitor.width)));
        const y = Math.max(monitor.y, Math.min(monitor.y + monitor.height - height,
            monitor.y + Math.round(rect.y * monitor.height)));
        actor.set_position(x, y); actor.set_size(width, height);
    }

    _renderWidget(id) {
        const item = this._widgets.get(id);
        if (!item) return;
        this._widgetScopes.get(id)?.dispose();
        const scope = new Lifecycle();
        this._widgetScopes.set(id, scope);
        item.body.destroy_all_children();
        switch (id) {
        case 'clock': this._renderClock(item); break;
        case 'calendar': this._renderCalendar(item, scope); break;
        case 'battery': this._renderBattery(item); break;
        case 'cpu': case 'memory': this._renderResource(id, item); break;
        case 'media': this._renderMedia(item, scope); break;
        case 'notes': this._renderNotes(item, scope); break;
        case 'focus': this._renderFocus(item); break;
        }
    }

    _label(item, key, text, style = '') {
        const label = new St.Label({text, x_expand: true, style_class: style});
        item.body.add_child(label);
        return label;
    }

    _renderClock(item) {
        const now = new Date();
        this._lastClockMinute = `${now.getHours()}:${now.getMinutes()}`;
        this._label(item, 'clock-time', now.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'}), 'aura-widget-clock-time');
        this._label(item, 'clock-date', now.toLocaleDateString([], {weekday: 'long', month: 'long', day: 'numeric'}), 'aura-widget-clock-date');
    }

    _renderCalendar(item, scope) {
        const year = this._calendarDate.getFullYear(), month = this._calendarDate.getMonth();
        const header = new St.BoxLayout({x_expand: true});
        const prev = new St.Button({label: '‹', accessible_name: 'Previous month', can_focus: true});
        const next = new St.Button({label: '›', accessible_name: 'Next month', can_focus: true});
        const title = new St.Label({text: this._calendarDate.toLocaleDateString([], {month: 'long', year: 'numeric'}),
            x_expand: true, x_align: Clutter.ActorAlign.CENTER});
        scope.connect(prev, 'clicked', () => { this._calendarDate.setMonth(month - 1); this._renderWidget('calendar'); });
        scope.connect(next, 'clicked', () => { this._calendarDate.setMonth(month + 1); this._renderWidget('calendar'); });
        header.add_child(prev); header.add_child(title); header.add_child(next); item.body.add_child(header);
        const first = new Date(year, month, 1);
        const offset = (first.getDay() + 6) % 7;
        const days = new Date(year, month + 1, 0).getDate();
        const now = new Date();
        const rows = ['Mo  Tu  We  Th  Fr  Sa  Su'];
        for (let week = 0; week < 6; week++) {
            const cells = Array.from({length: 7}, (_, day) => {
                const number = week * 7 + day - offset + 1;
                if (number < 1 || number > days) return '  ';
                return `${number === now.getDate() && month === now.getMonth() && year === now.getFullYear() ? '•' : ''}${String(number).padStart(2, ' ')}`;
            });
            if (cells.some(value => value.trim())) rows.push(cells.join('  '));
        }
        item.body.add_child(new St.Label({text: rows.join('\n'), style_class: 'aura-widget-calendar-grid'}));
    }

    _renderBattery(item) {
        const percent = this._battery?.get_cached_property('Percentage')?.deep_unpack();
        const state = this._battery?.get_cached_property('State')?.deep_unpack();
        if (percent === undefined) {
            this._label(item, 'battery', 'Battery status unavailable', 'dim-label'); return;
        }
        const status = [1, 5].includes(state) ? 'Charging' : [2, 6].includes(state) ? 'Discharging' : 'On battery';
        this._label(item, 'battery', `${Math.round(percent)}% · ${status}`, 'aura-widget-value');
    }

    _renderResource(id, item) {
        const value = id === 'cpu' ? this._cpu : this._memory;
        this._label(item, id, value === null ? 'Waiting for sample…' : value, 'aura-widget-value');
    }

    _renderMedia(item, scope) {
        const metadata = this._mpris?.get_cached_property('Metadata')?.deep_unpack();
        const title = metadata?.['xesam:title']?.deep_unpack?.() ?? 'No media playing';
        const artist = metadata?.['xesam:artist']?.deep_unpack?.()?.join(', ') ?? '';
        item.body.add_child(new St.Label({text: title, x_expand: true, style_class: 'aura-widget-value'}));
        if (artist) item.body.add_child(new St.Label({text: artist, x_expand: true, style_class: 'dim-label'}));
        const controls = new St.BoxLayout({x_expand: true});
        const previous = this._mediaButton(scope, 'media-skip-backward-symbolic', 'Previous', 'Previous');
        const playing = this._mpris?.get_cached_property('PlaybackStatus')?.deep_unpack() === 'Playing';
        const toggle = this._mediaButton(scope, playing ? 'media-playback-pause-symbolic' : 'media-playback-start-symbolic', 'Play or pause', 'PlayPause');
        const next = this._mediaButton(scope, 'media-skip-forward-symbolic', 'Next', 'Next');
        controls.add_child(previous); controls.add_child(toggle); controls.add_child(next); item.body.add_child(controls);
    }

    _mediaButton(scope, iconName, label, method) {
        const button = new St.Button({child: new St.Icon({icon_name: iconName, icon_size: 16}),
            accessible_name: label, can_focus: true, reactive: true});
        button.sensitive = !!this._mpris;
        scope.connect(button, 'clicked', () => {
            const proxy = this._mpris;
            proxy?.call(method, null, Gio.DBusCallFlags.NONE, 1500,
                this._proxyCancel, (_proxy, result) => { try { proxy.call_finish(result); } catch (_) {} });
        });
        return button;
    }

    _renderNotes(item, scope) {
        const entry = new St.Entry({text: this._settings.get_string('widget-notes'),
            hint_text: 'Write a private local note…', accessible_name: 'Aura local notes', x_expand: true});
        const save = new St.Button({label: 'Save note', can_focus: true, accessible_name: 'Save local note'});
        scope.connect(save, 'clicked', () => this._settings.set_string('widget-notes', entry.get_text().slice(0, 8192)));
        item.body.add_child(entry); item.body.add_child(save);
    }

    _renderFocus(item) {
        const deadline = Number(this._settings.get_string('command-focus-deadline'));
        if (!this._settings.get_boolean('control-center-focus-mode') || !Number.isSafeInteger(deadline)) {
            this._label(item, 'focus', 'Focus mode is off', 'dim-label'); return;
        }
        const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
        this._label(item, 'focus', `Focus · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`, 'aura-widget-value');
    }

    _watchBattery(lifecycle) {
        Gio.DBusProxy.new_for_bus(Gio.BusType.SYSTEM, Gio.DBusProxyFlags.NONE, null,
            'org.freedesktop.UPower', '/org/freedesktop/UPower/devices/DisplayDevice',
            'org.freedesktop.UPower.Device', this._proxyCancel, (_source, result) => {
                if (this._proxyCancel.is_cancelled()) return;
                try {
                    this._battery = Gio.DBusProxy.new_for_bus_finish(result);
                    lifecycle.connect(this._battery, 'g-properties-changed', () => this._refresh('battery'));
                    this._refresh('battery');
                } catch (_) { this._refresh('battery'); }
            });
    }

    _watchMedia(lifecycle) {
        const bus = Gio.DBus.session;
        const ownerSignal = bus.signal_subscribe('org.freedesktop.DBus', 'org.freedesktop.DBus', 'NameOwnerChanged',
            '/org/freedesktop/DBus', null, Gio.DBusSignalFlags.NONE,
            (_c, _sender, _path, _iface, _member, params) => {
                const [name] = params.deep_unpack();
                if (name.startsWith('org.mpris.MediaPlayer2.')) this._findMediaPlayer();
            });
        lifecycle.add(() => bus.signal_unsubscribe(ownerSignal));
        this._findMediaPlayer();
    }

    _findMediaPlayer() {
        Gio.DBus.session.call('org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus', 'ListNames',
            null, new GLib.VariantType('(as)'), Gio.DBusCallFlags.NONE, 1200, this._proxyCancel, (_bus, result) => {
                if (this._proxyCancel.is_cancelled()) return;
                try {
                    const names = Gio.DBus.session.call_finish(result).deep_unpack()[0];
                    const name = names.find(item => item.startsWith('org.mpris.MediaPlayer2.'));
                    if (!name) { this._mediaScope?.dispose(); this._mediaScope = null; this._mpris = null; this._refresh('media'); return; }
                    if (name === this._mpris?.get_name()) return;
                    Gio.DBusProxy.new_for_bus(Gio.BusType.SESSION, Gio.DBusProxyFlags.NONE, null, name,
                        '/org/mpris/MediaPlayer2', 'org.mpris.MediaPlayer2.Player', this._proxyCancel,
                        (_source, proxyResult) => {
                            if (this._proxyCancel.is_cancelled()) return;
                            try {
                                this._mediaScope?.dispose();
                                this._mediaScope = new Lifecycle();
                                this._mpris = Gio.DBusProxy.new_for_bus_finish(proxyResult);
                                this._mediaScope.connect(this._mpris, 'g-properties-changed', () => this._refresh('media'));
                                this._refresh('media');
                            } catch (_) { this._mpris = null; this._refresh('media'); }
                        });
                } catch (_) { this._mpris = null; this._refresh('media'); }
            });
    }

    _refresh(id) { if (this._widgets.has(id)) this._renderWidget(id); }

    _resourceSample() {
        if (this._config.widgetIds.includes('cpu')) try {
            const stat = new TextDecoder().decode(Gio.File.new_for_path('/proc/stat').load_contents(null)[1]);
            const fields = stat.split('\n', 1)[0].trim().split(/\s+/).slice(1).map(Number);
            const idle = fields[3] + (fields[4] ?? 0);
            const total = fields.reduce((sum, value) => sum + value, 0);
            if (this._lastCpu) {
                const totalDelta = total - this._lastCpu.total, idleDelta = idle - this._lastCpu.idle;
                if (totalDelta > 0) this._cpu = `${Math.round((1 - idleDelta / totalDelta) * 100)}% CPU`;
            }
            this._lastCpu = {total, idle};
        } catch (_) { this._cpu = 'CPU usage unavailable'; }
        if (this._config.widgetIds.includes('memory')) try {
            const memory = new TextDecoder().decode(Gio.File.new_for_path('/proc/meminfo').load_contents(null)[1]);
            const values = Object.fromEntries([...memory.matchAll(/^(MemTotal|MemAvailable):\s+(\d+) kB$/gm)].map(match => [match[1], Number(match[2])]));
            if (values.MemTotal && values.MemAvailable) {
                const used = values.MemTotal - values.MemAvailable;
                this._memory = `${(used / 1048576).toFixed(1)} / ${(values.MemTotal / 1048576).toFixed(1)} GiB`;
            }
        } catch (_) { this._memory = 'Memory usage unavailable'; }
        this._lastResourceAt = GLib.get_monotonic_time();
        this._refresh('cpu'); this._refresh('memory');
    }

    _visible() {
        return this._root.visible && !Shell51.overviewVisible() && !Shell51.isScreenLocked();
    }

    _syncSources() {
        const visible = this._visible();
        if (!visible) {
            if (this._resourceSource) GLib.source_remove(this._resourceSource);
            if (this._clockSource) GLib.source_remove(this._clockSource);
            this._resourceSource = this._clockSource = 0;
            return;
        }
        if (this._config.widgetIds.some(id => id === 'cpu' || id === 'memory') && !this._resourceSource) {
            this._resourceSample();
            this._resourceSource = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, this._config.widgetSampleInterval, () => {
                if (!this._visible()) { this._resourceSource = 0; return GLib.SOURCE_REMOVE; }
                this._resourceSample(); return GLib.SOURCE_CONTINUE;
            });
        }
        if (this._config.widgetIds.some(id => ['clock', 'calendar', 'focus'].includes(id)) && !this._clockSource) {
            const interval = widgetTickInterval(this._config.widgetIds);
            this._clockSource = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, interval, () => {
                if (!this._visible()) { this._clockSource = 0; return GLib.SOURCE_REMOVE; }
                const now = new Date();
                if (this._lastClockMinute !== `${now.getHours()}:${now.getMinutes()}`)
                    this._refresh('clock');
                this._refresh('focus');
                const stamp = now.toDateString();
                if (stamp !== this._lastDateStamp) {
                    this._lastDateStamp = stamp;
                    if (this._calendarDate.getMonth() === now.getMonth() &&
                        this._calendarDate.getFullYear() === now.getFullYear()) {
                        this._calendarDate = now; this._renderWidget('calendar');
                    }
                }
                return GLib.SOURCE_CONTINUE;
            });
        }
    }
}
