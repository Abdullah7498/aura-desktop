import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {extractAccentFromPixels} from './adaptive-color.js';
import {reportAuraError} from './errors.js';
import * as Shell51 from '../compat/shell51.js';

/** Event-driven local wallpaper watcher. It performs one scaled decode on change. */
export class AdaptiveAccent {
    constructor(lifecycle, interfaceSettings, onAccent, appearance = 'system') {
        this._interfaceSettings = interfaceSettings;
        this._appearance = appearance;
        this._wallpaperSettings = new Gio.Settings({schema_id: 'org.gnome.desktop.background'});
        this._onAccent = onAccent;
        this._lastAccent = undefined;
        lifecycle.connect(this._wallpaperSettings, 'changed::picture-uri', () => this.refresh());
        lifecycle.connect(this._wallpaperSettings, 'changed::picture-uri-dark', () => this.refresh());
        lifecycle.connect(interfaceSettings, 'changed::color-scheme', () => this.refresh());
    }

    refresh() {
        let accent = null;
        try {
            const dark = this._appearance === 'dark' ||
                (this._appearance === 'system' && Shell51.systemColorScheme(this._interfaceSettings) === 'dark');
            const darkUri = this._wallpaperSettings.get_string('picture-uri-dark');
            const uri = (dark && darkUri) || this._wallpaperSettings.get_string('picture-uri');
            accent = extractWallpaperAccent(uri);
        } catch (error) {
            reportAuraError(error, {module: 'adaptive-colors', phase: 'wallpaper-extraction'});
        }
        if (accent === this._lastAccent)
            return;
        this._lastAccent = accent;
        this._onAccent(accent);
    }
}

function extractWallpaperAccent(uri) {
    if (typeof uri !== 'string' || !uri.startsWith('file:'))
        return null;
    const [filename, hostname] = GLib.filename_from_uri(uri);
    if (!filename || (hostname && hostname !== 'localhost'))
        return null;
    const pixbuf = GdkPixbuf.Pixbuf.new_from_file_at_scale(filename, 40, 40, true);
    return extractAccentFromPixels(
        pixbuf.get_pixels(), pixbuf.get_width(), pixbuf.get_height(),
        pixbuf.get_rowstride(), pixbuf.get_n_channels());
}
