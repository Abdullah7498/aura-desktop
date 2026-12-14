import Clutter from 'gi://Clutter';
import St from 'gi://St';
import {Lifecycle} from '../core/lifecycle.js';
import * as Shell51 from '../compat/shell51.js';

export class FloatingDock {
    constructor(lifecycle, theme, config, settings) {
        this._lifecycle = lifecycle;
        this._theme = theme;
        this._config = config;
        this._itemsLifecycle = null;
        this._apps = Shell51.appSystem();
        this._shown = !config.dockAutohide;
        this._actor = new St.BoxLayout({style_class: 'aura-dock', reactive: true, track_hover: true,
            vertical: config.dockPosition !== 'bottom', x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER});
        lifecycle.add(() => theme.reset(this._actor));
        theme.styleDock(this._actor);
        this._render();
        Shell51.addChrome(lifecycle, this._actor, {trackFullscreen: true});
        lifecycle.add(() => this._itemsLifecycle?.dispose());
        this._position();
        lifecycle.connect(this._actor, 'notify::width', () => this._position());
        lifecycle.connect(this._actor, 'notify::height', () => this._position());
        Shell51.connectFocusChanges(lifecycle, () => { this._render(); this._position(); });
        Shell51.connectAppStateChanges(lifecycle, () => this._render());
        Shell51.connectFavoriteChanges(lifecycle, () => this._render());
        Shell51.connectMonitorChanges(lifecycle, () => this._position());
        Shell51.addKeybinding(lifecycle, settings, 'toggle-dock', () => this._toggle());
        if (config.dockAutohide) {
            this._actor.opacity = 0;
            this._reveal = new St.Widget({reactive: true, track_hover: true,
                x_align: Clutter.ActorAlign.FILL, y_align: Clutter.ActorAlign.FILL});
            Shell51.addChrome(lifecycle, this._reveal);
            this._positionReveal();
            lifecycle.connect(this._reveal, 'notify::hover', () => {
                if (this._reveal.hover)
                    this._show();
                else
                    this._hideLater();
            });
            lifecycle.connect(this._actor, 'notify::hover', () => {
                if (this._actor.hover)
                    this._show();
                else
                    this._hideLater();
            });
            Shell51.connectMonitorChanges(lifecycle, () => this._positionReveal());
        }
    }

    _render() {
        this._itemsLifecycle?.dispose();
        this._itemsLifecycle = new Lifecycle();
        this._actor.destroy_all_children();
        const favorites = global.settings.get_strv('favorite-apps');
        const running = this._apps.get_running().map(app => app.get_id()).filter(Boolean);
        for (const id of [...new Set([...favorites, ...running])]) {
            const app = this._apps.lookup_app(id);
            if (!app)
                continue;
            const button = new St.Button({reactive: true, can_focus: true, track_hover: true,
                accessible_name: app.get_name(), style_class: 'aura-dock-button'});
            const icon = app.create_icon_texture(Math.min(this._theme.iconSize('dock'), this._config.dockIconSize - 12));
            button.set_child(icon);
            this._itemsLifecycle.add(() => this._theme.reset(button));
            this._theme.styleButton(button, this._config.dockIconSize);
            this._itemsLifecycle.connect(button, 'clicked', () => app.activate());
            this._actor.add_child(button);
        }
    }

    _position() {
        const monitor = Shell51.primaryMonitor();
        if (!monitor)
            return;
        const bottom = this._config.dockPosition === 'bottom';
        const extent = this._config.dockIconSize + 28;
        this._actor.set_position(
            bottom ? monitor.x + Math.round((monitor.width - this._actor.width) / 2) :
                (this._config.dockPosition === 'left' ? monitor.x + 12 : monitor.x + monitor.width - extent - 12),
            bottom ? monitor.y + monitor.height - extent - 18 :
                monitor.y + Math.round((monitor.height - this._actor.height) / 2));
    }

    _positionReveal() {
        const monitor = Shell51.primaryMonitor();
        if (!monitor)
            return;
        if (this._config.dockPosition === 'bottom')
            this._reveal.set_position(monitor.x + Math.round(monitor.width / 2) - 48, monitor.y + monitor.height - 3);
        else if (this._config.dockPosition === 'left')
            this._reveal.set_position(monitor.x, monitor.y + Math.round(monitor.height / 2) - 48);
        else
            this._reveal.set_position(monitor.x + monitor.width - 3, monitor.y + Math.round(monitor.height / 2) - 48);
        this._reveal.set_size(this._config.dockPosition === 'bottom' ? 96 : 3,
            this._config.dockPosition === 'bottom' ? 3 : 96);
    }

    _show() {
        this._cancelHide();
        this._shown = true;
        this._actor.ease({opacity: 255, duration: this._theme.animationDuration('dock'), mode: Clutter.AnimationMode.EASE_OUT_QUAD});
    }

    _toggle() {
        if (this._shown) {
            this._cancelHide();
            this._shown = false;
            this._actor.ease({opacity: 0, duration: this._theme.animationDuration('dock'), mode: Clutter.AnimationMode.EASE_IN_QUAD});
        } else {
            this._show();
        }
    }

    _hideLater() {
        this._cancelHide();
        this._hideTimer = this._lifecycle.timeout(320, () => {
            this._hideTimer = null;
            if (!this._actor.hover && !this._reveal.hover) {
                this._shown = false;
                this._actor.ease({opacity: 0, duration: this._theme.animationDuration('dock'), mode: Clutter.AnimationMode.EASE_IN_QUAD});
            }
        }, Shell51.timeoutSource);
    }

    _cancelHide() {
        this._hideTimer?.();
        this._hideTimer = null;
    }
}
