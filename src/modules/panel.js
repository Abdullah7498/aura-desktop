import * as Shell51 from '../compat/shell51.js';

/** Applies reversible appearance changes to GNOME Shell's existing top panel. */
export class AuraPanel {
    constructor(lifecycle, config, theme) {
        this._panel = Shell51.topPanel();
        this._theme = theme;
        this._panel.add_style_class_name('aura-signature-panel');
        lifecycle.add(() => {
            this._panel.remove_style_class_name('aura-signature-panel');
            this._theme.reset(this._panel);
        });
        this._theme.stylePanel(this._panel);
    }
}
