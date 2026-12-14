import Clutter from 'gi://Clutter';
import St from 'gi://St';
import GLib from 'gi://GLib';
import {Lifecycle} from '../core/lifecycle.js';
import {dockSnapshot} from '../core/dock-model.js';
import * as Shell51 from '../compat/shell51.js';

const isVertical = position => position === 'left' || position === 'right';

/** Favorites and running apps share Shell's existing AppSystem and favorites store. */
export class FloatingDock {
    constructor(lifecycle, theme, config, settings) {
        this._lifecycle = lifecycle;
        this._theme = theme;
        this._config = config;
        this._apps = Shell51.appSystem();
        this._favorites = Shell51.favorites();
        this._itemsLifecycle = null;
        this._revealed = !config.dockAutohide;
        this._actor = new St.BoxLayout({style_class: 'aura-dock', reactive: true, track_hover: true,
            vertical: isVertical(config.dockPosition), x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER});
        lifecycle.add(() => this._actor.destroy());
        lifecycle.add(() => theme.reset(this._actor));
        theme.styleDock(this._actor, config);
        this._render();
        Shell51.addChrome(lifecycle, this._actor, {trackFullscreen: config.dockIntelligentHide});
        this._tooltip = new St.Label({style_class: 'aura-dock-tooltip', visible: false, reactive: false});
        lifecycle.add(() => this._tooltip.destroy());
        lifecycle.add(() => theme.reset(this._tooltip));
        theme.styleDockTooltip(this._tooltip);
        Shell51.addChrome(lifecycle, this._tooltip, {affectsStruts: false});
        lifecycle.add(() => this._hideTooltip());
        lifecycle.add(() => this._itemsLifecycle?.dispose());
        lifecycle.add(() => { if (this._renderSource) GLib.source_remove(this._renderSource); });
        this._position();
        lifecycle.connect(this._actor, 'notify::width', () => this._position());
        lifecycle.connect(this._actor, 'notify::height', () => this._position());
        Shell51.connectFocusChanges(lifecycle, () => {
            this._updateIntelligentVisibility();
        });
        Shell51.connectAppStateChanges(lifecycle, () => this._scheduleRender());
        Shell51.connectFavoriteChanges(lifecycle, () => this._scheduleRender());
        Shell51.connectMonitorChanges(lifecycle, () => {
            this._position();
            this._positionReveal();
        });
        Shell51.addKeybinding(lifecycle, settings, 'toggle-dock', () => this._toggle());

        if (config.dockAutohide || config.dockIntelligentHide) {
            this._actor.opacity = 0;
            this._reveal = new St.Widget({reactive: true, track_hover: true,
                x_align: Clutter.ActorAlign.FILL, y_align: Clutter.ActorAlign.FILL,
                accessible_name: 'Reveal Aura Dock'});
            lifecycle.add(() => this._reveal.destroy());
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
            this._updateIntelligentVisibility();
        }
    }

    _render() {
        const favorites = global.settings.get_strv('favorite-apps');
        const {ordered, running, layoutSignature} = dockSnapshot(favorites,
            this._apps.get_running().map(app => app.get_id()));
        if (layoutSignature === this._layoutSignature) {
            for (const id of ordered) this._updateRunning(id, running.has(id));
            return;
        }
        this._layoutSignature = layoutSignature;
        this._buttons = new Map();
        this._hideTooltip();
        this._itemsLifecycle?.dispose();
        this._itemsLifecycle = new Lifecycle();
        this._actor.destroy_all_children();
        for (const id of ordered) {
            const app = this._apps.lookup_app(id);
            if (!app)
                continue;
            const isRunning = running.has(id);
            const button = new St.Button({reactive: true, can_focus: true, track_hover: true,
                accessible_name: `${app.get_name()}${isRunning ? ', running' : ''}`,
                style_class: 'aura-dock-button'});
            const content = new St.BoxLayout({vertical: true, x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER, style_class: 'aura-dock-icon-stack'});
            const icon = app.create_icon_texture(Math.min(this._theme.iconSize('dock'), this._config.dockIconSize - 16));
            const indicator = new St.Widget({style_class: `aura-dock-indicator${isRunning ? ' running' : ''}`,
                width: isRunning ? 5 : 0, height: 5, visible: isRunning,
                accessible_name: isRunning ? 'Running application' : ''});
            this._itemsLifecycle.add(() => this._theme.reset(indicator));
            if (isRunning)
                this._theme.styleRunningIndicator(indicator);
            content.add_child(icon);
            content.add_child(indicator);
            button.set_child(content);
            this._itemsLifecycle.add(() => this._theme.reset(button));
            this._theme.styleButton(button, this._config.dockIconSize);
            this._itemsLifecycle.connect(button, 'clicked', () => Shell51.activateApp(app));
            this._itemsLifecycle.connect(button, 'notify::hover', () => {
                if (button.hover) this._showTooltipLater(button, app.get_name());
                else this._hideTooltip();
            });
            if (this._config.dockMagnify) {
                this._itemsLifecycle.connect(button, 'notify::hover', () => {
                    const scale = button.hover ? 1.16 : 1;
                    button.ease({scale_x: scale, scale_y: scale,
                        duration: this._theme.animationDuration('dock'),
                        mode: Clutter.AnimationMode.EASE_OUT_QUAD});
                });
            }
            const isFavorite = favorites.includes(id);
            const menu = Shell51.createAppContextMenu(button, app, {
                activate: () => Shell51.activateApp(app),
                isFavorite,
                toggleFavorite: () => isFavorite ? this._favorites.removeFavorite(id) : this._favorites.addFavorite(id),
            });
            this._itemsLifecycle.add(() => menu.destroy());
            this._itemsLifecycle.connect(button, 'button-press-event', (_actor, event) => {
                if (event.get_button() !== 3)
                    return Clutter.EVENT_PROPAGATE;
                menu.open();
                return Clutter.EVENT_STOP;
            });
            this._actor.add_child(button);
            this._buttons.set(id, {button, indicator, name: app.get_name(), isRunning});
        }
    }

    _updateRunning(id, isRunning) {
        const item = this._buttons?.get(id);
        if (!item || item.isRunning === isRunning) return;
        item.isRunning = isRunning;
        item.button.accessible_name = `${item.name}${isRunning ? ', running' : ''}`;
        item.indicator.visible = isRunning;
        item.indicator.width = isRunning ? 5 : 0;
        item.indicator.accessible_name = isRunning ? 'Running application' : '';
        if (isRunning) {
            item.indicator.add_style_class_name('running');
            this._theme.styleRunningIndicator(item.indicator);
        } else {
            item.indicator.remove_style_class_name('running');
            this._theme.reset(item.indicator);
        }
    }

    _scheduleRender() {
        if (this._renderSource) return;
        this._renderSource = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._renderSource = 0;
            this._render();
            return GLib.SOURCE_REMOVE;
        });
    }

    _showTooltipLater(button, label) {
        this._hideTooltip();
        this._tooltipScope = new Lifecycle();
        this._tooltipScope.timeout(350, () => {
            if (!button.hover) return;
            this._tooltip.text = label;
            this._tooltip.show();
            const [x, y] = button.get_transformed_position();
            const monitor = this._monitor();
            const width = this._tooltip.get_preferred_width(-1)[1];
            const height = this._tooltip.get_preferred_height(-1)[1];
            const position = this._config.dockPosition;
            const tipX = position === 'left' ? x + button.width + 10 :
                position === 'right' ? x - width - 10 : x + (button.width - width) / 2;
            const tipY = position === 'top' ? y + button.height + 10 :
                position === 'bottom' ? y - height - 10 : y + (button.height - height) / 2;
            this._tooltip.set_position(Math.max(monitor.x, Math.min(tipX, monitor.x + monitor.width - width)),
                Math.max(monitor.y, Math.min(tipY, monitor.y + monitor.height - height)));
        }, Shell51.timeoutSource);
    }

    _hideTooltip() {
        this._tooltipScope?.dispose();
        this._tooltipScope = null;
        if (this._tooltip) this._tooltip.hide();
    }

    _monitor() {
        return Shell51.monitorAt(this._config.dockMonitor);
    }

    _position() {
        const monitor = this._monitor();
        if (!monitor)
            return;
        const {dockPosition: position, dockLayout, dockIconSize} = this._config;
        const attached = dockLayout === 'attached';
        const spacing = this._theme.spacing('dock');
        const margin = attached ? 0 : Math.max(8, Math.round(spacing * 1.5));
        const extent = dockIconSize + 2 * spacing + (attached ? 0 : 2 * margin);
        let x, y;
        if (position === 'top' || position === 'bottom') {
            x = monitor.x + Math.round((monitor.width - this._actor.width) / 2);
            y = position === 'top' ? monitor.y + margin : monitor.y + monitor.height - (this._actor.height || extent) - margin;
        } else {
            x = position === 'left' ? monitor.x + margin : monitor.x + monitor.width - (this._actor.width || extent) - margin;
            y = monitor.y + Math.round((monitor.height - this._actor.height) / 2);
        }
        this._actor.set_position(x, y);
    }

    _positionReveal() {
        const monitor = this._monitor();
        if (!monitor || !this._reveal)
            return;
        const {dockPosition: position} = this._config;
        const edge = 3;
        if (position === 'bottom')
            this._reveal.set_position(monitor.x + Math.round(monitor.width / 2) - 48, monitor.y + monitor.height - edge);
        else if (position === 'top')
            this._reveal.set_position(monitor.x + Math.round(monitor.width / 2) - 48, monitor.y);
        else if (position === 'left')
            this._reveal.set_position(monitor.x, monitor.y + Math.round(monitor.height / 2) - 48);
        else
            this._reveal.set_position(monitor.x + monitor.width - edge, monitor.y + Math.round(monitor.height / 2) - 48);
        this._reveal.set_size(isVertical(position) ? edge : 96, isVertical(position) ? 96 : edge);
    }

    _overlapsFocusedWindow() {
        if (!this._config.dockIntelligentHide)
            return false;
        const window = global.display.focus_window;
        const monitor = this._monitor();
        if (!window || !monitor || window.minimized)
            return false;
        const rect = window.get_frame_rect();
        const strip = 56;
        const position = this._config.dockPosition;
        const edge = position === 'top' ? {x: monitor.x, y: monitor.y, width: monitor.width, height: strip} :
            position === 'bottom' ? {x: monitor.x, y: monitor.y + monitor.height - strip, width: monitor.width, height: strip} :
                position === 'left' ? {x: monitor.x, y: monitor.y, width: strip, height: monitor.height} :
                    {x: monitor.x + monitor.width - strip, y: monitor.y, width: strip, height: monitor.height};
        const xOverlap = rect.x < edge.x + edge.width && rect.x + rect.width > edge.x;
        const yOverlap = rect.y < edge.y + edge.height && rect.y + rect.height > edge.y;
        return xOverlap && yOverlap;
    }

    _updateIntelligentVisibility() {
        if (!this._reveal)
            return;
        if (this._overlapsFocusedWindow() && !this._actor.hover)
            this._hide();
        else if (!this._config.dockAutohide || this._actor.hover)
            this._show();
    }

    _show() {
        this._cancelHide();
        this._revealed = true;
        this._actor.ease({opacity: 255, duration: this._theme.animationDuration('dock'), mode: Clutter.AnimationMode.EASE_OUT_QUAD});
    }

    _hide() {
        this._cancelHide();
        this._revealed = false;
        this._actor.ease({opacity: 0, duration: this._theme.animationDuration('dock'), mode: Clutter.AnimationMode.EASE_IN_QUAD});
    }

    _toggle() {
        if (this._revealed)
            this._hide();
        else
            this._show();
    }

    _hideLater() {
        this._cancelHide();
        this._hideTimer = this._lifecycle.timeout(320, () => {
            this._hideTimer = null;
            if (this._actor.hover || this._reveal?.hover)
                return;
            if (this._config.dockIntelligentHide && !this._overlapsFocusedWindow())
                this._show();
            else if (this._config.dockAutohide || this._config.dockIntelligentHide)
                this._hide();
        }, Shell51.timeoutSource);
    }

    _cancelHide() {
        this._hideTimer?.();
        this._hideTimer = null;
    }
}
