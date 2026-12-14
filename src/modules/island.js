import St from 'gi://St';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import {Lifecycle} from '../core/lifecycle.js';
import {IslandActivityModel} from '../core/island-model.js';
import {ShellActivityProviders} from './island/shell-providers.js';
import {MprisProvider} from './island/mpris-provider.js';
import {SystemActivityProviders} from './island/system-providers.js';
import * as Shell51 from '../compat/shell51.js';

const ACTIVITY_ICONS = Object.freeze({
    mpris: 'audio-x-generic-symbolic', volume: 'audio-volume-high-symbolic',
    brightness: 'display-brightness-symbolic', battery: 'battery-symbolic',
    bluetooth: 'bluetooth-active-symbolic', notifications: 'preferences-system-notifications-symbolic',
    recording: 'media-record-symbolic', timer: 'alarm-symbolic',
});

/** Native, event-driven contextual activity surface. */
export class AuraIsland {
    constructor(lifecycle, theme, config, settings) {
        this._lifecycle = lifecycle;
        this._theme = theme;
        this._config = config;
        this._settings = settings;
        this._model = new IslandActivityModel();
        this._renderLifecycle = new Lifecycle();
        this._expirations = new Map();
        this._expanded = false;
        this._timerDeadline = 0;
        this._root = new St.BoxLayout({vertical: true, reactive: true, can_focus: true,
            track_hover: true, visible: false, style_class: 'aura-island'});
        this._header = new St.BoxLayout({x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        this._title = new St.Label({y_align: Clutter.ActorAlign.CENTER, x_expand: true});
        this._header.add_child(this._title);
        this._content = new St.BoxLayout({vertical: true, visible: false, x_expand: true});
        this._root.add_child(this._header);
        this._root.add_child(this._content);
        this._theme.styleIsland(this._root, config);
        this._root.opacity = 0;
        lifecycle.add(() => this._root.destroy());
        Shell51.addChrome(lifecycle, this._root, {affectsStruts: false});
        Shell51.addKeybinding(lifecycle, settings, 'toggle-island', () => this._toggleExpanded());
        lifecycle.add(() => this._renderLifecycle.dispose());
        lifecycle.connect(this._root, 'button-press-event', (_actor, event) => {
            if (event.get_source() !== this._root) return Clutter.EVENT_PROPAGATE;
            this._toggleExpanded(); return Clutter.EVENT_STOP;
        });
        lifecycle.connect(this._root, 'key-press-event', (_actor, event) => {
            if (event.get_key_symbol() === Clutter.KEY_Escape && this._expanded) {
                this._setExpanded(false); return Clutter.EVENT_STOP;
            }
            if ([Clutter.KEY_Return, Clutter.KEY_space].includes(event.get_key_symbol())) {
                this._toggleExpanded(); return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });
        this._position();
        Shell51.connectMonitorChanges(lifecycle, () => this._position());
        lifecycle.connect(Shell51.screenShield(), 'locked-changed', () => {
            if (Shell51.isScreenLocked()) {
                this._root.remove_all_transitions();
                this._hiding = false;
                this._root.hide();
            } else {
                this._render();
            }
        });

        const emit = (kind, id, item) => {
            if (kind === 'remove') this._remove(id);
            else if (kind === 'persistent') this._upsert({...item, persistent: true});
            else this._temporary(id, item);
        };
        this._providers = new Lifecycle();
        lifecycle.add(() => this._providers.dispose());
        if (config.islandMprisEnabled) new MprisProvider(this._providers, config, emit);
        new SystemActivityProviders(this._providers, config, emit);
        new ShellActivityProviders(this._providers, config,
            (id, item) => emit('temporary', id, item),
            item => emit('persistent', item.id, item),
            id => emit('remove', id));
        lifecycle.add(() => {
            for (const source of this._expirations.values()) Shell51.timeoutSource.clear_timeout(source);
            this._expirations.clear();
            if (this._timerSource) GLib.source_remove(this._timerSource);
            this._theme.reset(this._root);
        });
    }

    _temporary(id, item) {
        this._upsert(item);
        this._clearExpiration(id);
        const remove = () => { this._expirations.delete(id); this._remove(id); };
        this._expirations.set(id, Shell51.timeoutSource.set_timeout(remove, this._config.islandDisplayDuration));
    }

    _upsert(item) {
        this._clearExpiration(item.id);
        const previous = item.id === 'timer' ? this._model.get('timer') : null;
        this._model.upsert(item);
        if (Shell51.isScreenLocked()) return;
        if (previous && item.id === 'timer' && previous.detail !== item.detail) {
            if (this._model.activities[0]?.id === 'timer')
                this._title.text = `Timer  ·  ${item.detail}`;
            const label = this._activityLabels?.get('timer');
            if (label) label.text = `Timer — ${item.detail}`;
            return;
        }
        this._render();
    }

    _clearExpiration(id) {
        const source = this._expirations.get(id);
        if (source) Shell51.timeoutSource.clear_timeout(source);
        this._expirations.delete(id);
    }

    _remove(id) {
        this._clearExpiration(id);
        this._model.remove(id);
        if (Shell51.isScreenLocked()) return;
        this._render();
    }

    _render() {
        this._renderLifecycle.dispose();
        this._renderLifecycle = new Lifecycle();
        this._activityLabels = new Map();
        const activities = this._model.activities;
        const item = activities[0];
        this._header.destroy_all_children();
        this._root.accessible_name = item ? `Aura Island: ${item.title}` : 'Aura Island';
        this._header.add_child(new St.Icon({icon_name: ACTIVITY_ICONS[item?.provider] ?? 'view-more-symbolic',
            icon_size: 18, style_class: 'aura-island-symbol'}));
        this._title = new St.Label({text: item ? `${item.title}${item.detail ? `  ·  ${item.detail}` : ''}` : 'Aura Island',
            y_align: Clutter.ActorAlign.CENTER, x_expand: true});
        this._title.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        this._title.clutter_text.single_line_mode = true;
        this._header.add_child(this._title);
        if (item?.media) {
            this._button('media-skip-backward-symbolic', 'Previous track', item.media.previous);
            this._button(item.media.status === 'Playing' ? 'media-playback-pause-symbolic' : 'media-playback-start-symbolic',
                item.media.status === 'Playing' ? 'Pause' : 'Play', item.media.toggle);
            this._button('media-skip-forward-symbolic', 'Next track', item.media.next);
        }
        this._content.destroy_all_children();
        if (this._expanded) {
            for (const activity of activities.slice(0, 5)) {
                const row = new St.BoxLayout({x_expand: true, style_class: 'aura-island-activity'});
                row.add_child(new St.Icon({icon_name: ACTIVITY_ICONS[activity.provider] ?? 'view-more-symbolic', icon_size: 16}));
                const label = new St.Label({text: `${activity.title}${activity.detail ? ` — ${activity.detail}` : ''}`, x_expand: true});
                label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
                label.clutter_text.single_line_mode = true;
                this._activityLabels.set(activity.id, label);
                row.add_child(label);
                this._content.add_child(row);
            }
            if (activities.length === 0) {
                if (this._config.islandTimerEnabled) {
                    this._content.add_child(new St.Label({text: 'No current activities. Add a timer to get started.'}));
                    this._button('list-add-symbolic', 'Start a 5 minute timer', () => this._startTimer(300));
                } else {
                    this._content.add_child(new St.Label({text: 'No current activities.'}));
                }
            } else if (activities.some(activity => activity.provider === 'timer')) {
                this._button('list-add-symbolic', 'Add one minute', () => this._startTimer(60, true));
                this._button('process-stop-symbolic', 'Cancel timer', () => this._cancelTimer());
            }
        }
        this._content.visible = this._expanded;
        this._root.set_size(this._config.islandWidth, this._expanded
            ? Math.min(300, this._config.islandHeight + this._content.get_n_children() * 38 + 20)
            : this._config.islandHeight);
        this._position();
        if (activities.length || this._expanded) this._show(); else this._hide();
    }

    _button(iconName, label, callback) {
        const button = new St.Button({child: new St.Icon({icon_name: iconName, icon_size: 16}),
            accessible_name: label, can_focus: true, reactive: true, style_class: 'aura-island-action'});
        this._renderLifecycle.connect(button, 'clicked', callback);
        this._header.add_child(button);
    }

    _startTimer(seconds, extend = false) {
        this._timerDeadline = Math.max(GLib.get_monotonic_time() / 1e6, extend ? this._timerDeadline : 0) + seconds;
        const update = () => {
            const remaining = Math.max(0, Math.ceil(this._timerDeadline - GLib.get_monotonic_time() / 1e6));
            if (!remaining) {
                this._timerSource = 0; this._timerDeadline = 0;
                this._temporary('timer-complete', {id: 'timer-complete', provider: 'timer',
                    priority: this._config.islandPriorityTimer, title: 'Timer complete', compact: true});
                this._remove('timer'); return GLib.SOURCE_REMOVE;
            }
            this._upsert({id: 'timer', provider: 'timer', priority: this._config.islandPriorityTimer,
                title: 'Timer', detail: `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`,
                compact: true, persistent: true});
            return GLib.SOURCE_CONTINUE;
        };
        if (this._timerSource) GLib.source_remove(this._timerSource);
        this._timerSource = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, update);
        update();
    }

    _cancelTimer() {
        if (this._timerSource) GLib.source_remove(this._timerSource);
        this._timerSource = 0; this._timerDeadline = 0; this._remove('timer');
    }

    _show() {
        if (Shell51.isScreenLocked()) return;
        if (this._root.visible && !this._hiding) return;
        this._root.remove_all_transitions();
        this._hiding = false;
        this._root.show();
        const duration = this._theme.motionDuration('island', this._config.islandAnimationDuration);
        if (duration) this._root.ease({opacity: 255,
            duration, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
        else this._root.opacity = 255;
    }

    _hide() {
        if (!this._root.visible) return;
        if (this._hiding) return;
        this._root.remove_all_transitions();
        const duration = this._theme.motionDuration('island', this._config.islandAnimationDuration);
        if (!duration) { this._root.hide(); return; }
        this._hiding = true;
        this._root.ease({opacity: 0, duration, mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            onComplete: () => { this._hiding = false; this._root.hide(); }});
    }

    _toggleExpanded() { this._setExpanded(!this._expanded); }

    _setExpanded(value) {
        this._expanded = value;
        this._render();
    }

    _position() {
        const monitor = Shell51.primaryMonitor();
        if (!monitor) return;
        const width = this._config.islandWidth;
        const height = this._root.height || this._config.islandHeight;
        const margin = 10;
        let x = Math.round(monitor.x + (monitor.width - width) / 2);
        let y = monitor.y + margin;
        if (this._config.islandPosition === 'top-left') x = monitor.x + margin;
        if (this._config.islandPosition === 'top-right') x = monitor.x + monitor.width - width - margin;
        if (this._config.islandPosition === 'bottom-center') y = monitor.y + monitor.height - height - margin;
        this._root.set_position(Math.round(x), Math.round(y));
    }
}
