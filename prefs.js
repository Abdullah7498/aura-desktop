import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';
import {THEME_PRESETS} from './src/core/theme-presets.js';
import {exportThemeDocument, parseThemeJson} from './src/core/theme-config.js';
import {validateConfig} from './src/core/config.js';

const PRESET_LABELS = {
    signature: 'Aura Signature', glass: 'Aura Glass', mono: 'Aura Mono',
    frost: 'Aura Frost', developer: 'Aura Developer', zen: 'Aura Zen', fluent: 'Aura Fluent',
};

function writeSettings(settings, values) {
    settings.delay();
    try {
        for (const [key, value] of Object.entries(values)) {
            const accepted = typeof value === 'boolean' ? settings.set_boolean(key, value) :
                typeof value === 'number' ? settings.set_int(key, value) : settings.set_string(key, value);
            if (!accepted)
                throw new Error(`Could not save ${key}`);
        }
        settings.apply();
    } catch (error) {
        settings.revert();
        throw error;
    }
}

export default class AuraPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage({title: 'Aura Signature', icon_name: 'applications-graphics-symbolic'});
        const themeGroup = new Adw.PreferencesGroup({title: 'Theme', description: 'Visual themes are independent of desktop layouts.'});
        const layoutGroup = new Adw.PreferencesGroup({title: 'Desktop Layout'});
        const brand = new Adw.ActionRow({title: 'Aura Desktop', subtitle: 'Elegance without limits.'});
        const mark = Gtk.Image.new_from_file(this.dir.get_child('assets').get_child('icons').get_child('aura-mark.svg').get_path());
        mark.set_pixel_size(36);
        brand.add_prefix(mark);
        themeGroup.add(brand);
        const themeIds = Object.keys(THEME_PRESETS);
        const presetModel = new Gtk.StringList();
        themeIds.forEach(id => presetModel.append(PRESET_LABELS[id]));
        const presetRow = new Adw.ComboRow({title: 'Preset', model: presetModel});
        presetRow.selected = Math.max(0, themeIds.indexOf(settings.get_string('theme-preset')));
        presetRow.connect('notify::selected', () => {
            const id = themeIds[presetRow.selected];
            if (id && id !== settings.get_string('theme-preset'))
                writeSettings(settings, {'theme-json': '', 'theme-preset': id});
        });
        themeGroup.add(presetRow);

        const appearanceModel = new Gtk.StringList();
        ['System', 'Light', 'Dark'].forEach(value => appearanceModel.append(value));
        const appearanceValues = ['system', 'light', 'dark'];
        const appearanceRow = new Adw.ComboRow({title: 'Appearance', model: appearanceModel});
        appearanceRow.selected = Math.max(0, appearanceValues.indexOf(settings.get_string('theme-appearance')));
        appearanceRow.connect('notify::selected', () => {
            const value = appearanceValues[appearanceRow.selected];
            if (value && value !== settings.get_string('theme-appearance'))
                settings.set_string('theme-appearance', value);
        });
        themeGroup.add(appearanceRow);

        const adaptiveRow = new Adw.SwitchRow({title: 'Wallpaper accent', subtitle: 'Sample a local wallpaper when it changes'});
        settings.bind('adaptive-accent', adaptiveRow, 'active', 0);
        themeGroup.add(adaptiveRow);

        const jsonGroup = new Adw.PreferencesGroup({title: 'Theme JSON', description: 'Import a validated theme document or export the current preset and overrides.'});
        const jsonView = new Gtk.TextView({wrap_mode: Gtk.WrapMode.WORD_CHAR, monospace: true,
            top_margin: 8, bottom_margin: 8, left_margin: 8, right_margin: 8});
        const scroller = new Gtk.ScrolledWindow({min_content_height: 180, child: jsonView,
            hexpand: true, vexpand: true});
        const editorRow = new Adw.ActionRow({title: 'Declarative theme document', subtitle: 'Export fills this editor. Copy or paste JSON here.'});
        editorRow.add_suffix(scroller);
        jsonGroup.add(editorRow);
        const actions = new Gtk.Box({orientation: Gtk.Orientation.HORIZONTAL, spacing: 8,
            margin_top: 8, margin_bottom: 8, margin_start: 12, margin_end: 12});
        const importButton = new Gtk.Button({label: 'Import JSON'});
        const exportButton = new Gtk.Button({label: 'Export JSON'});
        const message = new Gtk.Label({xalign: 0, wrap: true, hexpand: true});
        actions.append(importButton);
        actions.append(exportButton);
        actions.append(message);
        jsonGroup.add(actions);
        importButton.connect('clicked', () => {
            const [start, end] = jsonView.buffer.get_bounds();
            const result = parseThemeJson(jsonView.buffer.get_text(start, end, false));
            if (!result.valid) {
                message.label = result.errors.join('\n');
                message.add_css_class('error');
                return;
            }
            const document = result.value;
            try {
                writeSettings(settings, {
                    'theme-preset': document.preset,
                    'theme-appearance': document.appearance,
                    'adaptive-accent': document.adaptiveAccent,
                    'theme-json': JSON.stringify(document),
                });
                presetRow.selected = themeIds.indexOf(document.preset);
                appearanceRow.selected = appearanceValues.indexOf(document.appearance);
                message.label = 'Theme imported.';
                message.remove_css_class('error');
            } catch (error) {
                message.label = error.message;
                message.add_css_class('error');
            }
        });
        exportButton.connect('clicked', () => {
            const document = exportThemeDocument(
                settings.get_string('theme-preset'), settings.get_string('theme-appearance'),
                settings.get_boolean('adaptive-accent'), settings.get_string('theme-json'));
            jsonView.buffer.set_text(JSON.stringify(document, null, 2), -1);
            message.label = 'Export ready. Copy the JSON from the editor.';
            message.remove_css_class('error');
        });

        const positionModel = new Gtk.StringList();
        ['Bottom', 'Left', 'Right'].forEach(value => positionModel.append(value));
        const positionRow = new Adw.ComboRow({title: 'Dock position', model: positionModel});
        settings.bind('dock-position', positionRow, 'selected', 0);
        layoutGroup.add(positionRow);

        const dockSize = new Adw.SpinRow({title: 'Dock size', subtitle: 'Button size in pixels',
            adjustment: new Gtk.Adjustment({lower: 36, upper: 88, step_increment: 2, page_increment: 8})});
        settings.bind('dock-icon-size', dockSize, 'value', 0);
        layoutGroup.add(dockSize);

        const autoHide = new Adw.SwitchRow({title: 'Autohide dock'});
        settings.bind('dock-autohide', autoHide, 'active', 0);
        layoutGroup.add(autoHide);

        const shortcut = new Adw.EntryRow({title: 'Dock visibility shortcut'});
        shortcut.set_text(settings.get_strv('toggle-dock')[0] ?? '');
        shortcut.connect('changed', row => {
            const result = validateConfig({toggleDockShortcut: row.text});
            if (result.valid) {
                row.remove_css_class('error');
                settings.set_strv('toggle-dock', [row.text]);
            } else {
                row.add_css_class('error');
            }
        });
        layoutGroup.add(shortcut);

        page.add(themeGroup);
        page.add(jsonGroup);
        page.add(layoutGroup);
        window.add(page);
    }
}
