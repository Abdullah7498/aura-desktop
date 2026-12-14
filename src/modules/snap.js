import {SNAP_LAYOUT_IDS} from '../core/config.js';
import * as Shell51 from '../compat/shell51.js';

/** Mutter-backed window placement actions. No global window manager is replaced. */
export class AuraSnap {
    constructor(lifecycle, config, settings) {
        this._config = config; this._settings = settings;
        this._floating = new Set(); this._restoreFrames = new Map(); this._nextSide = 0;
        for (const name of SNAP_LAYOUT_IDS)
            Shell51.addKeybinding(lifecycle, settings, `snap-${name}`, () => this._snapFocused(name));
        Shell51.addKeybinding(lifecycle, settings, 'snap-float', () => this._toggleFloating());
        if (config.snapAutoTile)
            Shell51.connectWindowCreated(lifecycle, (_display, window) => this._autoTile(window, lifecycle));
    }

    _snapFocused(layout) {
        const window = Shell51.focusedWindow();
        if (!window || this._floating.has(window.get_id())) return;
        this._snap(window, layout);
    }

    _snap(window, layout) {
        const area = Shell51.workAreaForWindow(window);
        const gap = this._config.snapGap;
        const halfWidth = Math.floor((area.width - gap * 3) / 2);
        const halfHeight = Math.floor((area.height - gap * 3) / 2);
        if (halfWidth < 120 || halfHeight < 80) return false;
        const left = area.x + gap, right = area.x + gap * 2 + halfWidth;
        const top = area.y + gap, bottom = area.y + gap * 2 + halfHeight;
        let rect;
        switch (layout) {
        case 'left': rect = {x: left, y: top, width: halfWidth, height: area.height - 2 * gap}; break;
        case 'right': rect = {x: right, y: top, width: halfWidth, height: area.height - 2 * gap}; break;
        case 'top': rect = {x: left, y: top, width: area.width - 2 * gap, height: halfHeight}; break;
        case 'bottom': rect = {x: left, y: bottom, width: area.width - 2 * gap, height: halfHeight}; break;
        case 'top-left': rect = {x: left, y: top, width: halfWidth, height: halfHeight}; break;
        case 'top-right': rect = {x: right, y: top, width: halfWidth, height: halfHeight}; break;
        case 'bottom-left': rect = {x: left, y: bottom, width: halfWidth, height: halfHeight}; break;
        case 'bottom-right': rect = {x: right, y: bottom, width: halfWidth, height: halfHeight}; break;
        default: return false;
        }
        return Shell51.moveResizeWindow(window, rect);
    }

    _toggleFloating() {
        const window = Shell51.focusedWindow();
        if (!window || !Shell51.isNormalWindow(window)) return;
        const id = window.get_id();
        if (this._floating.has(id)) {
            this._floating.delete(id);
            const frame = this._restoreFrames.get(id);
            this._restoreFrames.delete(id);
            if (frame) Shell51.moveResizeWindow(window, frame);
        } else {
            const frame = window.get_frame_rect();
            this._restoreFrames.set(id, {x: frame.x, y: frame.y, width: frame.width, height: frame.height});
            this._floating.add(id);
        }
    }

    _autoTile(window, lifecycle) {
        lifecycle.timeout(350, () => {
            if (!this._config.snapAutoTile || !Shell51.isNormalWindow(window) ||
                this._floating.has(window.get_id()) || window.is_fullscreen() || Shell51.isWindowMaximized(window)) return;
            this._snap(window, this._nextSide++ % 2 ? 'right' : 'left');
        }, Shell51.timeoutSource);
    }
}
