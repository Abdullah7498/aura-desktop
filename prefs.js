import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';
import {THEME_PRESETS} from './src/core/theme-presets.js';
import {exportThemeDocument, parseThemeJson, validateThemeDocument} from './src/core/theme-config.js';
import {validateConfig, SNAP_LAYOUT_IDS} from './src/core/config.js';
import {ConfigurationHistory, parseProfilesJson, readStudioValues, saveProfile, deleteProfile,
    STUDIO_SETTING_TYPES} from './src/core/studio.js';
import {CONTROL_CENTER_CONTROLS, validateControlCenterLayouts, saveControlCenterLayout} from './src/core/control-center-model.js';
import {validateCommandDocument} from './src/core/command-model.js';
import {WIDGET_IDS, validateWidgetLayout} from './src/core/widgets-model.js';
import {validateSpacesDocument} from './src/core/spaces-model.js';
import {validateCanvas, validateContext, validateEdge, validateFlow} from './src/core/innovations-model.js';

const PRESET_LABELS = {
    signature: 'Aura Signature', glass: 'Aura Glass', mono: 'Aura Mono',
    frost: 'Aura Frost', developer: 'Aura Developer', zen: 'Aura Zen', fluent: 'Aura Fluent',
};
const THEME_IDS = Object.keys(THEME_PRESETS);
const APPEARANCES = ['system', 'light', 'dark'];
const PERFORMANCE_PROFILES = ['lite', 'balanced', 'ultra'];
const PROFILE_DURATIONS = {lite: 70, balanced: 160, ultra: 260};

function hexToRgba(hex) {
    const rgba = new Gdk.RGBA();
    rgba.parse(hex);
    return rgba;
}

function rgbaToHex(rgba) {
    const channel = value => Math.max(0, Math.min(255, Math.round(value * 255))).toString(16).padStart(2, '0');
    return `#${channel(rgba.red)}${channel(rgba.green)}${channel(rgba.blue)}`;
}

function themeDocument(settings) {
    return exportThemeDocument(settings.get_string('theme-preset'), settings.get_string('theme-appearance'),
        settings.get_boolean('adaptive-accent'), settings.get_string('theme-json'));
}

function setStatus(label, text, isError = false) {
    label.label = text;
    if (isError) label.add_css_class('error');
    else label.remove_css_class('error');
}

function addStatus(group) {
    const label = new Gtk.Label({xalign: 0, wrap: true, selectable: true, margin_top: 4, margin_bottom: 4});
    label.add_css_class('dim-label');
    group.add(label);
    return label;
}

function bindSetting(settings, key, row, property) {
    settings.bind(key, row, property, Gio.SettingsBindFlags.DEFAULT);
}

function connectTracked(settings, signal, callback, tracked) {
    const id = settings.connect(signal, callback);
    tracked.push([settings, id]);
    return id;
}

function runSafely(action, status, onSuccess = 'Saved.') {
    try {
        action();
        if (status) setStatus(status, onSuccess);
        return true;
    } catch (error) {
        if (status) setStatus(status, error.message, true);
        return false;
    }
}

function addResetSuffix(row, history, keys, status) {
    if (typeof row.add_suffix !== 'function')
        return;
    const button = new Gtk.Button({label: 'Reset', valign: Gtk.Align.CENTER});
    button.add_css_class('flat');
    button.connect('clicked', () => runSafely(() => history.reset(keys), status, 'Restored the default value.'));
    row.add_suffix(button);
}

function makePage(window, title, iconName, description) {
    const page = new Adw.PreferencesPage({title, icon_name: iconName});
    if (description)
        page.add(new Adw.PreferencesGroup({description}));
    window.add(page);
    return page;
}

function makeGroup(page, title, description = '') {
    const group = new Adw.PreferencesGroup({title, description});
    page.add(group);
    return group;
}

function chooseJsonFile(window, action, title, acceptLabel, callback) {
    const chooser = Gtk.FileChooserNative.new(title, window, action, acceptLabel, 'Cancel');
    if (action === Gtk.FileChooserAction.SAVE)
        chooser.set_current_name(`${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`);
    chooser.connect('response', (_dialog, response) => {
        if (response === Gtk.ResponseType.ACCEPT) {
            const file = chooser.get_file();
            callback(file);
        }
        chooser.destroy();
    });
    chooser.show();
}

function readLocalJson(file, maxBytes) {
    if (!file?.is_native()) throw new TypeError('Select a local JSON file.');
    const info = file.query_info('standard::size,standard::type', Gio.FileQueryInfoFlags.NONE, null);
    if (info.get_file_type() !== Gio.FileType.REGULAR || info.get_size() > maxBytes)
        throw new TypeError(`JSON must be a regular file no larger than ${maxBytes} bytes.`);
    const [, bytes] = file.load_contents(null);
    if (bytes.length > maxBytes)
        throw new TypeError(`JSON must be no larger than ${maxBytes} bytes.`);
    return new TextDecoder().decode(bytes);
}

function makeActionRow(group, title, subtitle = '') {
    const row = new Adw.ActionRow({title, subtitle});
    group.add(row);
    return row;
}

function makeCombo(group, {title, values, labels = values, selected, onChange, reset, status, tracked, settings, settingKey,
    successMessage = 'Saved.'}) {
    const model = new Gtk.StringList();
    labels.forEach(label => model.append(label));
    const row = new Adw.ComboRow({title, model});
    let syncing = false;
    row.selected = Math.max(0, selected);
    row.connect('notify::selected', () => {
        if (syncing)
            return;
        const value = values[row.selected];
        if (value !== undefined)
            runSafely(() => onChange(value), status, successMessage);
    });
    row._auraSyncSelected = index => {
        syncing = true;
        row.selected = index;
        syncing = false;
    };
    if (settingKey) {
        connectTracked(settings, `changed::${settingKey}`, () => {
            const current = settings.get_string(settingKey);
            const index = values.indexOf(current);
            if (index >= 0 && row.selected !== index)
                row._auraSyncSelected(index);
        }, tracked);
    }
    group.add(row);
    if (reset)
        addResetSuffix(row, reset.history, reset.keys, status);
    return row;
}

function makeColorControl(group, title, value, onChange, {status, onReject, onReset} = {}) {
    const row = new Adw.ActionRow({title});
    const dialog = new Adw.ColorDialog({with_alpha: false});
    const button = new Adw.ColorDialogButton({dialog, rgba: hexToRgba(value), valign: Gtk.Align.CENTER});
    row.add_suffix(button);
    if (onReset) {
        const reset = new Gtk.Button({label: 'Reset', valign: Gtk.Align.CENTER});
        reset.add_css_class('flat');
        reset.connect('clicked', () => runSafely(onReset, status, `${title} restored to the theme default.`));
        row.add_suffix(reset);
    }
    row.activatable_widget = button;
    group.add(row);
    let updating = false;
    button.connect('notify::rgba', () => {
        if (updating)
            return;
        const chosen = rgbaToHex(button.rgba);
        const accepted = runSafely(() => onChange(chosen), status, `${title} updated.`);
        if (!accepted) {
            updating = true;
            button.rgba = hexToRgba(onReject());
            updating = false;
        }
    });
    return {row, button, refresh(hex) {
        updating = true;
        button.rgba = hexToRgba(hex);
        updating = false;
    }};
}

function updateTheme(history, settings, mutator) {
    const document = themeDocument(settings);
    mutator(document);
    const validation = validateThemeDocument(document);
    if (!validation.valid)
        throw new TypeError(validation.errors.join('; '));
    history.apply({'theme-json': JSON.stringify(validation.value)});
}

function effectiveToken(document, component, token) {
    return document.components[component]?.[token] ?? document.tokens[token];
}

function makeThemeSlider(group, {title, component, token, min, max, step, settings, history,
    status, tracked, timers}) {
    const row = new Adw.ActionRow({title});
    const scale = Gtk.Scale.new_with_range(Gtk.Orientation.HORIZONTAL, min, max, step);
    scale.set_draw_value(true);
    scale.set_value_pos(Gtk.PositionType.RIGHT);
    scale.set_width_request(190);
    scale.set_digits(step < 1 ? 2 : 0);
    scale.set_value(effectiveToken(themeDocument(settings), component, token));
    row.add_suffix(scale);
    const reset = new Gtk.Button({label: 'Reset', valign: Gtk.Align.CENTER});
    reset.add_css_class('flat');
    reset.connect('clicked', () => {
        if (source) {
            GLib.source_remove(source);
            timers.delete(source);
            source = 0;
        }
        runSafely(() => updateTheme(history, settings, document => {
            if (document.components[component]) {
                delete document.components[component][token];
                if (Object.keys(document.components[component]).length === 0)
                    delete document.components[component];
            }
        }), status, `${title} restored to the theme default.`);
    });
    row.add_suffix(reset);
    group.add(row);
    let updating = false;
    let source = 0;
    const refresh = () => {
        updating = true;
        scale.set_value(effectiveToken(themeDocument(settings), component, token));
        updating = false;
    };
    scale.connect('value-changed', () => {
        if (updating)
            return;
        if (source) {
            GLib.source_remove(source);
            timers.delete(source);
        }
        source = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 180, () => {
            timers.delete(source);
            source = 0;
            const chosen = token === 'opacity' ? Number(scale.get_value().toFixed(2)) : Math.round(scale.get_value());
            runSafely(() => updateTheme(history, settings, document => {
                document.components[component] ??= {};
                document.components[component][token] = chosen;
            }), status, `${title} updated.`);
            if (status?.has_css_class('error'))
                refresh();
            return GLib.SOURCE_REMOVE;
        });
        timers.add(source);
    });
    connectTracked(settings, 'changed::theme-json', refresh, tracked);
    connectTracked(settings, 'changed::theme-preset', refresh, tracked);
    return row;
}

function addSettingCombo(group, {settings, history, key, title, values, labels, type = 'string', tracked, status}) {
    const getter = type === 'int' ? () => settings.get_int(key) :
        type === 'strv' ? () => settings.get_strv(key) : () => settings.get_string(key);
    const setter = value => history.apply({[key]: value});
    const current = getter();
    const selected = values.findIndex(value => Array.isArray(value) ? JSON.stringify(value) === JSON.stringify(current) : value === current);
    const row = makeCombo(group, {title, values, labels, selected, onChange: setter,
        settingKey: type === 'string' ? key : null, tracked, settings, status,
        reset: {history, keys: [key]}});
    if (type !== 'string') {
        connectTracked(settings, `changed::${key}`, () => {
            const latest = getter();
            const index = values.findIndex(value => Array.isArray(value) ? JSON.stringify(value) === JSON.stringify(latest) : value === latest);
            if (index >= 0 && row.selected !== index)
                row._auraSyncSelected(index);
        }, tracked);
    }
    return row;
}

function addSwitch(group, {settings, history, key, title, subtitle = '', tracked, status}) {
    const row = new Adw.SwitchRow({title, subtitle});
    bindSetting(settings, key, row, 'active');
    addResetSuffix(row, history, [key], status);
    group.add(row);
    return row;
}

function addSpin(group, {settings, history, key, title, subtitle = '', min, max, step = 1, tracked, status}) {
    const row = new Adw.SpinRow({title, subtitle,
        adjustment: new Gtk.Adjustment({lower: min, upper: max, step_increment: step, page_increment: step * 4})});
    bindSetting(settings, key, row, 'value');
    addResetSuffix(row, history, [key], status);
    group.add(row);
    return row;
}

function addSettingSlider(group, {settings, history, key, title, min, max, step = 1,
    status, tracked, timers}) {
    const row = new Adw.ActionRow({title});
    const scale = Gtk.Scale.new_with_range(Gtk.Orientation.HORIZONTAL, min, max, step);
    scale.set_draw_value(true);
    scale.set_value_pos(Gtk.PositionType.RIGHT);
    scale.set_digits(0);
    scale.set_width_request(200);
    row.add_suffix(scale);
    group.add(row);
    addResetSuffix(row, history, [key], status);
    let syncing = false;
    let source = 0;
    const refresh = () => {
        syncing = true;
        scale.set_value(settings.get_int(key));
        syncing = false;
    };
    refresh();
    scale.connect('value-changed', () => {
        if (syncing)
            return;
        if (source) {
            GLib.source_remove(source);
            timers.delete(source);
        }
        source = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 160, () => {
            timers.delete(source);
            source = 0;
            runSafely(() => history.apply({[key]: Math.round(scale.get_value())}), status);
            return GLib.SOURCE_REMOVE;
        });
        timers.add(source);
    });
    connectTracked(settings, `changed::${key}`, refresh, tracked);
    return row;
}

function makePresetPreview(preset) {
    const area = new Gtk.DrawingArea({content_width: 138, content_height: 30, hexpand: false});
    const tokens = preset.tokens;
    const colors = [tokens.accentLight, tokens.backgroundLight, tokens.foregroundLight,
        tokens.accentDark, tokens.backgroundDark, tokens.foregroundDark];
    area.set_draw_func((_area, cr, width, height) => {
        const gap = 5;
        const chipWidth = (width - gap * (colors.length - 1)) / colors.length;
        colors.forEach((hex, index) => {
            const red = Number.parseInt(hex.slice(1, 3), 16) / 255;
            const green = Number.parseInt(hex.slice(3, 5), 16) / 255;
            const blue = Number.parseInt(hex.slice(5, 7), 16) / 255;
            cr.setSourceRGB(red, green, blue);
            const x = index * (chipWidth + gap);
            const radius = 5;
            cr.newPath();
            cr.arc(x + chipWidth - radius, radius, radius, -Math.PI / 2, 0);
            cr.arc(x + chipWidth - radius, height - radius, radius, 0, Math.PI / 2);
            cr.arc(x + radius, height - radius, radius, Math.PI / 2, Math.PI);
            cr.arc(x + radius, radius, radius, Math.PI, Math.PI * 1.5);
            cr.closePath();
            cr.fill();
        });
    });
    return area;
}

function addPreviewRow(group, id, settings, history, tracked) {
    const row = new Adw.ActionRow({title: PRESET_LABELS[id], activatable: true});
    row.add_suffix(makePresetPreview(THEME_PRESETS[id]));
    const refresh = () => { row.subtitle = settings.get_string('theme-preset') === id ?
        'Selected · Light and dark preview' : 'Light and dark color preview'; };
    refresh();
    connectTracked(settings, 'changed::theme-preset', refresh, tracked);
    row.connect('activated', () => {
        try { history.apply({'theme-preset': id, 'theme-json': ''}); } catch (error) { logError(error); }
    });
    group.add(row);
}

function addIndividualReset(group, history, status) {
    const keys = Object.keys(STUDIO_SETTING_TYPES);
    const model = new Gtk.StringList();
    keys.forEach(key => model.append(key.replaceAll('-', ' ')));
    const row = new Adw.ActionRow({title: 'Reset one setting', subtitle: 'Select a stored setting to restore its schema default.'});
    const dropdown = new Gtk.DropDown({model, valign: Gtk.Align.CENTER});
    row.add_suffix(dropdown);
    const reset = new Gtk.Button({label: 'Reset', valign: Gtk.Align.CENTER});
    row.add_suffix(reset);
    group.add(row);
    reset.connect('clicked', () => {
        const key = keys[dropdown.selected];
        if (key)
            runSafely(() => history.reset([key]), status, `${key} restored to its default.`);
    });
}

function addResetAll(group, history, parent, status) {
    const row = new Adw.ActionRow({title: 'Reset all Aura settings',
        subtitle: 'Restore defaults and remove saved profiles.'});
    const button = new Gtk.Button({label: 'Reset all', valign: Gtk.Align.CENTER});
    button.add_css_class('destructive-action');
    row.add_suffix(button);
    row.activatable_widget = button;
    button.connect('clicked', () => {
        const dialog = new Gtk.MessageDialog({transient_for: parent, modal: true,
            message_type: Gtk.MessageType.WARNING, buttons: Gtk.ButtonsType.CANCEL,
            text: 'Reset all Aura settings?', secondary_text: 'This restores every setting to its default and deletes saved profiles.'});
        dialog.add_button('Reset All', Gtk.ResponseType.ACCEPT);
        dialog.connect('response', (_dialog, response) => {
            dialog.close();
            if (response === Gtk.ResponseType.ACCEPT)
                runSafely(() => history.resetAll(), status, 'All Aura settings were restored.');
        });
        dialog.present();
    });
    group.add(row);
}

export default class AuraPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        window.set_title('Aura Studio');
        window.set_default_size(860, 640);
        const settings = this.getSettings();
        const tracked = [];
        const timers = new Set();
        const status = {};
        const history = new ConfigurationHistory(settings, {onError: error => logError(error, '[Aura Studio] configuration')});
        window.connect('close-request', () => {
            for (const source of timers)
                GLib.source_remove(source);
            timers.clear();
            history.dispose();
            for (const [object, id] of tracked)
                object.disconnect(id);
            return false;
        });

        const overview = makePage(window, 'Overview', 'applications-graphics-symbolic', 'Aura Studio keeps visual themes separate from desktop layout. Changes apply live and can be undone during this session.');
        const overviewGroup = makeGroup(overview, 'Aura Desktop', 'Elegance without limits.');
        const brand = makeActionRow(overviewGroup, 'Aura Studio', `Version ${this.metadata.version ?? 'development'} · Native GTK4 and Libadwaita preferences`);
        const mark = Gtk.Image.new_from_file(this.dir.get_child('assets').get_child('icons').get_child('aura-mark.svg').get_path());
        mark.set_pixel_size(36);
        brand.add_prefix(mark);
        const historyRow = makeActionRow(overviewGroup, 'Configuration history', 'Undo and redo Aura settings changed while this window is open.');
        const undo = new Gtk.Button({label: 'Undo', valign: Gtk.Align.CENTER});
        const redo = new Gtk.Button({label: 'Redo', valign: Gtk.Align.CENTER});
        historyRow.add_suffix(undo);
        historyRow.add_suffix(redo);
        const updateHistoryButtons = () => {
            undo.sensitive = history.canUndo;
            redo.sensitive = history.canRedo;
        };
        undo.connect('clicked', () => { runSafely(() => history.undo(), status.overview, 'Change undone.'); updateHistoryButtons(); });
        redo.connect('clicked', () => { runSafely(() => history.redo(), status.overview, 'Change restored.'); updateHistoryButtons(); });
        status.overview = addStatus(overviewGroup);
        let historyRefreshSource = 0;
        connectTracked(settings, 'changed', () => {
            if (historyRefreshSource)
                return;
            historyRefreshSource = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
                timers.delete(historyRefreshSource);
                historyRefreshSource = 0;
                updateHistoryButtons();
                return GLib.SOURCE_REMOVE;
            });
            timers.add(historyRefreshSource);
        }, tracked);
        const overviewTheme = makeActionRow(overviewGroup, 'Active theme', PRESET_LABELS[settings.get_string('theme-preset')] ?? 'Aura Signature');
        connectTracked(settings, 'changed::theme-preset', () => {
            overviewTheme.subtitle = PRESET_LABELS[settings.get_string('theme-preset')] ?? 'Aura Signature';
        }, tracked);

        const appearance = makePage(window, 'Appearance', 'applications-graphics-symbolic', 'Choose a color scheme and review appearance behavior.');
        const appearanceGroup = makeGroup(appearance, 'Appearance');
        addSettingCombo(appearanceGroup, {settings, history, key: 'theme-appearance', title: 'Color scheme',
            values: APPEARANCES, labels: ['Follow system', 'Light', 'Dark'], status: status.appearance ??= addStatus(appearanceGroup), tracked});
        makeActionRow(appearanceGroup, 'Wallpaper accent', 'Enable this in Modules to sample a local wallpaper when it changes.');
        makeActionRow(appearanceGroup, 'Application compatibility', 'Aura styles its own Shell surfaces. It does not force themes onto GTK, Qt, or Electron applications.');

        const themes = makePage(window, 'Themes', 'applications-graphics-symbolic', 'Choose an Aura preset or import and export a validated declarative theme document.');
        const presetGroup = makeGroup(themes, 'Theme presets', 'Selecting a preset clears imported overrides.');
        THEME_IDS.forEach(id => addPreviewRow(presetGroup, id, settings, history, tracked));
        const themeFileGroup = makeGroup(themes, 'Theme JSON', 'Only validated JSON values are accepted; theme code and CSS are never executed.');
        const jsonView = new Gtk.TextView({wrap_mode: Gtk.WrapMode.WORD_CHAR, monospace: true,
            top_margin: 8, bottom_margin: 8, left_margin: 8, right_margin: 8, vexpand: true});
        const scroller = new Gtk.ScrolledWindow({min_content_height: 160, child: jsonView, hexpand: true, vexpand: true});
        const jsonRow = makeActionRow(themeFileGroup, 'Theme document', 'Copy an exported document or paste JSON to import it.');
        jsonRow.add_suffix(scroller);
        const themeActions = new Gtk.Box({orientation: Gtk.Orientation.HORIZONTAL, spacing: 8,
            margin_top: 8, margin_bottom: 8, margin_start: 12, margin_end: 12});
        const importButton = new Gtk.Button({label: 'Import JSON'});
        const exportButton = new Gtk.Button({label: 'Export JSON'});
        const resetTheme = new Gtk.Button({label: 'Reset theme overrides'});
        themeActions.append(importButton);
        themeActions.append(exportButton);
        themeActions.append(resetTheme);
        themeFileGroup.add(themeActions);
        status.themes = addStatus(themeFileGroup);
        importButton.connect('clicked', () => {
            const [start, end] = jsonView.buffer.get_bounds();
            const parsed = parseThemeJson(jsonView.buffer.get_text(start, end, false));
            if (!parsed.valid) {
                setStatus(status.themes, parsed.errors.join('\n'), true);
                return;
            }
            const document = parsed.value;
            runSafely(() => history.apply({
                'theme-preset': document.preset,
                'theme-appearance': document.appearance,
                'adaptive-accent': document.adaptiveAccent,
                'theme-json': JSON.stringify(document),
            }), status.themes, 'Theme imported and applied.');
        });
        exportButton.connect('clicked', () => {
            jsonView.buffer.set_text(JSON.stringify(themeDocument(settings), null, 2), -1);
            setStatus(status.themes, 'Export ready. Copy the JSON from the editor.');
        });
        resetTheme.connect('clicked', () => runSafely(() => history.reset(['theme-json']), status.themes, 'Theme overrides reset.'));
        connectTracked(settings, 'changed::theme-json', () => setStatus(status.themes, 'Theme changes are applied live.'), tracked);

        const colors = makePage(window, 'Colors', 'applications-graphics-symbolic', 'Color edits pass contrast validation before being applied.');
        const globalColors = makeGroup(colors, 'Palette accents', 'These are the light and dark accent tokens for the selected theme.');
        status.colors = addStatus(globalColors);
        const accentControls = {};
        for (const [title, token] of [['Light accent', 'accentLight'], ['Dark accent', 'accentDark']]) {
            const document = themeDocument(settings);
            accentControls[token] = makeColorControl(globalColors, title, document.tokens[token], chosen => {
                updateTheme(history, settings, theme => { theme.tokens[token] = chosen; });
            }, {status: status.colors, onReject: () => themeDocument(settings).tokens[token], onReset: () => {
                const preset = settings.get_string('theme-preset');
                updateTheme(history, settings, theme => { theme.tokens[token] = THEME_PRESETS[preset].tokens[token]; });
            }});
        }
        const componentColors = makeGroup(colors, 'Component overrides', 'Dock, Panel, Island, and Control Center colors can be customized independently. Contrast is checked for both light and dark appearances.');
        const componentColorControls = {};
        for (const component of ['dock', 'panel', 'island', 'controlCenter', 'popover', 'widget']) {
            const componentLabel = {dock: 'Dock', panel: 'Panel', island: 'Island', controlCenter: 'Control Center', popover: 'Aura Command', widget: 'Widgets'}[component];
            const group = makeGroup(colors, `${componentLabel} colors`);
            for (const [label, token] of [['Accent', 'accentColor'], ['Background', 'backgroundColor'], ['Foreground', 'foregroundColor']]) {
                const document = themeDocument(settings);
                const base = document.tokens;
                const fallback = token === 'accentColor' ? base.accentLight :
                    token === 'backgroundColor' ? base.backgroundLight : base.foregroundLight;
                const initial = document.components[component]?.[token] ?? fallback;
                componentColorControls[`${component}.${token}`] = makeColorControl(group, `${component} ${label}`, initial, chosen => {
                    updateTheme(history, settings, theme => {
                        theme.components[component] ??= {};
                        theme.components[component][token] = chosen;
                    });
                }, {status: status.colors, onReject: () => {
                    const current = themeDocument(settings);
                    return current.components[component]?.[token] ?? (token === 'accentColor' ? current.tokens.accentLight :
                        token === 'backgroundColor' ? current.tokens.backgroundLight : current.tokens.foregroundLight);
                }, onReset: () => updateTheme(history, settings, theme => {
                    if (theme.components[component]) {
                        delete theme.components[component][token];
                        if (Object.keys(theme.components[component]).length === 0)
                            delete theme.components[component];
                    }
                })});
            }
        }
        const refreshColorControls = () => {
            const current = themeDocument(settings);
            for (const token of ['accentLight', 'accentDark'])
                accentControls[token].refresh(current.tokens[token]);
            for (const component of ['dock', 'panel', 'island', 'controlCenter', 'popover', 'widget']) {
                for (const token of ['accentColor', 'backgroundColor', 'foregroundColor']) {
                    const fallback = token === 'accentColor' ? current.tokens.accentLight :
                        token === 'backgroundColor' ? current.tokens.backgroundLight : current.tokens.foregroundLight;
                    componentColorControls[`${component}.${token}`].refresh(current.components[component]?.[token] ?? fallback);
                }
            }
        };
        connectTracked(settings, 'changed::theme-json', refreshColorControls, tracked);
        connectTracked(settings, 'changed::theme-preset', refreshColorControls, tracked);

        const dock = makePage(window, 'Dock', 'view-grid-symbolic', 'Configure the optional native Aura dock.');
        const dockGroup = makeGroup(dock, 'Placement and behavior');
        status.dock = addStatus(dockGroup);
        addSettingCombo(dockGroup, {settings, history, key: 'dock-position', title: 'Position',
            type: 'int', values: [0, 1, 2, 3], labels: ['Top', 'Bottom', 'Left', 'Right'], status: status.dock, tracked});
        addSettingCombo(dockGroup, {settings, history, key: 'dock-layout', title: 'Layout',
            values: ['floating', 'attached'], labels: ['Floating', 'Attached'], status: status.dock, tracked});
        addSpin(dockGroup, {settings, history, key: 'dock-monitor', title: 'Monitor index', subtitle: '-1 selects the primary monitor', min: -1, max: 7, status: status.dock});
        addSettingSlider(dockGroup, {settings, history, key: 'dock-icon-size', title: 'Icon size (pixels)', min: 36, max: 88, step: 2, status: status.dock, tracked, timers});
        addSwitch(dockGroup, {settings, history, key: 'dock-autohide', title: 'Auto-hide', status: status.dock});
        addSwitch(dockGroup, {settings, history, key: 'dock-intelligent-hide', title: 'Intelligent edge hide', subtitle: 'Hide when the focused window overlaps the dock edge.', status: status.dock});
        addSwitch(dockGroup, {settings, history, key: 'dock-magnify', title: 'Icon magnification', subtitle: 'Enlarge the hovered icon.', status: status.dock});
        const shortcut = new Adw.EntryRow({title: 'Visibility shortcut'});
        shortcut.set_text(settings.get_strv('toggle-dock')[0] ?? '');
        shortcut.connect('changed', row => {
            const value = row.text;
            const validation = validateConfig({toggleDockShortcut: value});
            if (!validation.valid) {
                row.add_css_class('error');
                setStatus(status.dock, 'Enter a valid GTK accelerator, for example <Super><Shift>d.', true);
                return;
            }
            row.remove_css_class('error');
            runSafely(() => history.apply({'toggle-dock': [value]}), status.dock);
        });
        connectTracked(settings, 'changed::toggle-dock', () => shortcut.set_text(settings.get_strv('toggle-dock')[0] ?? ''), tracked);
        dockGroup.add(shortcut);
        addResetSuffix(shortcut, history, ['toggle-dock'], status.dock);
        const dockStyle = makeGroup(dock, 'Dock surface');
        makeThemeSlider(dockStyle, {title: 'Surface opacity', component: 'dock', token: 'opacity', min: 0.5, max: 1, step: 0.01, settings, history, status: status.dock, tracked, timers, window});
        makeThemeSlider(dockStyle, {title: 'Corner radius', component: 'dock', token: 'cornerRadius', min: 0, max: 40, step: 1, settings, history, status: status.dock, tracked, timers, window});
        makeThemeSlider(dockStyle, {title: 'Padding and spacing', component: 'dock', token: 'spacing', min: 0, max: 32, step: 1, settings, history, status: status.dock, tracked, timers, window});
        makeThemeSlider(dockStyle, {title: 'Item gap', component: 'dock', token: 'gap', min: 0, max: 32, step: 1, settings, history, status: status.dock, tracked, timers, window});

        const panel = makePage(window, 'Panel', 'view-list-symbolic', 'Customize GNOME Shell’s native top panel without replacing its clock or system status controls.');
        const panelGroup = makeGroup(panel, 'Panel layout');
        status.panel = addStatus(panelGroup);
        addSettingCombo(panelGroup, {settings, history, key: 'panel-style', title: 'Style',
            values: ['floating', 'attached'], labels: ['Floating', 'Attached'], status: status.panel, tracked});
        makeActionRow(panelGroup, 'Clock format', 'Uses GNOME’s system date and time format. Shell 51 has no supported extension API for overriding it.');
        addSettingSlider(panelGroup, {settings, history, key: 'panel-height', title: 'Height (pixels)', min: 28, max: 64, status: status.panel, tracked, timers});
        addSettingSlider(panelGroup, {settings, history, key: 'panel-margin', title: 'Floating margin (pixels)', min: 0, max: 48, status: status.panel, tracked, timers});
        addSwitch(panelGroup, {settings, history, key: 'panel-show-workspaces', title: 'Workspace indicator', status: status.panel});
        addSwitch(panelGroup, {settings, history, key: 'panel-show-app-menu', title: 'Applications menu', subtitle: 'Opens the GNOME Applications view.', status: status.panel});
        const order = settings.get_strv('panel-component-order');
        addSettingCombo(panelGroup, {settings, history, key: 'panel-component-order', title: 'Aura indicator order',
            type: 'strv', values: [['workspaces', 'applications'], ['applications', 'workspaces']],
            labels: ['Workspaces first', 'Applications first'], status: status.panel, tracked});
        const panelStyle = makeGroup(panel, 'Panel surface');
        makeThemeSlider(panelStyle, {title: 'Surface opacity', component: 'panel', token: 'opacity', min: 0.5, max: 1, step: 0.01, settings, history, status: status.panel, tracked, timers, window});
        makeThemeSlider(panelStyle, {title: 'Corner radius', component: 'panel', token: 'cornerRadius', min: 0, max: 40, step: 1, settings, history, status: status.panel, tracked, timers, window});
        makeThemeSlider(panelStyle, {title: 'Component spacing', component: 'panel', token: 'spacing', min: 0, max: 32, step: 1, settings, history, status: status.panel, tracked, timers, window});

        const island = makePage(window, 'Island', 'view-more-symbolic', 'Configure Aura Island. Notifications are represented generically and hidden while the screen is locked.');
        const islandGroup = makeGroup(island, 'Position and interaction');
        status.island = addStatus(islandGroup);
        addSwitch(islandGroup, {settings, history, key: 'island-enabled', title: 'Enable Aura Island', status: status.island});
        addSettingCombo(islandGroup, {settings, history, key: 'island-position', title: 'Position', type: 'int', values: [0, 1, 2, 3], labels: ['Top center', 'Top left', 'Top right', 'Bottom center'], status: status.island, tracked});
        addSettingCombo(islandGroup, {settings, history, key: 'island-shape', title: 'Shape', values: ['capsule', 'rounded'], labels: ['Capsule', 'Rounded'], status: status.island, tracked});
        for (const [key, title, min, max, step] of [
            ['island-width', 'Width (pixels)', 260, 620, 10], ['island-height', 'Compact height (pixels)', 40, 120, 2],
            ['island-corner-radius', 'Corner radius (pixels)', 0, 48, 1], ['island-opacity', 'Opacity (%)', 50, 100, 1],
            ['island-animation-duration', 'Animation duration (ms)', 0, 500, 10],
            ['island-display-duration', 'Temporary activity duration (ms)', 1000, 10000, 250],
        ]) addSettingSlider(islandGroup, {settings, history, key, title, min, max, step, status: status.island, tracked, timers});
        const islandProviders = makeGroup(island, 'Activity providers');
        for (const [key, title, subtitle] of [
            ['island-mpris-enabled', 'Music and media controls', 'MPRIS players on the session bus.'],
            ['island-volume-enabled', 'Volume changes', 'Uses GNOME Shell’s shared audio mixer.'],
            ['island-brightness-enabled', 'Brightness changes', 'Uses GNOME Shell’s brightness manager.'],
            ['island-battery-enabled', 'Battery and charging', 'Uses UPower when available.'],
            ['island-bluetooth-enabled', 'Bluetooth events', 'Generic connection status without device names.'],
            ['island-timer-enabled', 'Timers', 'Start a five minute timer from the expanded surface.'],
            ['island-notifications-enabled', 'Notifications', 'Generic activity only; lock screen privacy is preserved.'],
            ['island-recording-enabled', 'Screen recording', 'Uses GNOME Shell’s recorder state when available.'],
        ]) addSwitch(islandProviders, {settings, history, key, title, subtitle, status: status.island});
        const islandPriorities = makeGroup(island, 'Activity priorities');
        for (const [key, title] of [
            ['island-priority-mpris', 'Music and media'], ['island-priority-volume', 'Volume'],
            ['island-priority-brightness', 'Brightness'], ['island-priority-battery', 'Battery'],
            ['island-priority-bluetooth', 'Bluetooth'], ['island-priority-timer', 'Timer'],
            ['island-priority-notifications', 'Notifications'], ['island-priority-recording', 'Recording'],
        ]) addSpin(islandPriorities, {settings, history, key, title, min: 0, max: 100, status: status.island});
        const islandShortcut = new Adw.EntryRow({title: 'Expand or collapse shortcut'});
        islandShortcut.set_text(settings.get_strv('toggle-island')[0] ?? '');
        islandShortcut.connect('changed', row => {
            const value = row.text;
            if (!validateConfig({toggleIslandShortcut: value}).valid) {
                row.add_css_class('error'); setStatus(status.island, 'Enter a valid GTK accelerator.', true); return;
            }
            row.remove_css_class('error'); runSafely(() => history.apply({'toggle-island': [value]}), status.island);
        });
        connectTracked(settings, 'changed::toggle-island', () => islandShortcut.set_text(settings.get_strv('toggle-island')[0] ?? ''), tracked);
        islandGroup.add(islandShortcut);
        addResetSuffix(islandShortcut, history, ['toggle-island'], status.island);
        const islandAvailability = makeGroup(island, 'Availability');
        makeActionRow(islandAvailability, 'Downloads', 'No common Shell or D-Bus progress source is available.');

        const controlCenter = makePage(window, 'Control Center', 'preferences-system-symbolic', 'Customize a native panel menu that uses GNOME Shell and desktop services for its controls. Unavailable hardware controls remain disabled.');
        const ccAppearance = makeGroup(controlCenter, 'Control Center appearance and placement');
        status.controlCenter = addStatus(ccAppearance);
        addSwitch(ccAppearance, {settings, history, key: 'control-center-enabled', title: 'Enable Aura Control Center', status: status.controlCenter});
        addSettingCombo(ccAppearance, {settings, history, key: 'control-center-position', title: 'Panel position',
            values: ['left', 'right'], labels: ['Left side', 'Right side'], status: status.controlCenter, tracked});
        addSettingCombo(ccAppearance, {settings, history, key: 'control-center-layout', title: 'Layout',
            values: ['compact', 'expanded'], labels: ['Compact', 'Expanded'], status: status.controlCenter, tracked});
        addSettingCombo(ccAppearance, {settings, history, key: 'control-center-control-size', title: 'Control size',
            values: ['small', 'normal', 'large'], labels: ['Small', 'Normal', 'Large'], status: status.controlCenter, tracked});
        addSwitch(ccAppearance, {settings, history, key: 'control-center-focus-mode', title: 'Focus Mode',
            subtitle: 'Suppress notification banners and restore their previous state when disabled.', status: status.controlCenter});
        addSettingSlider(ccAppearance, {settings, history, key: 'control-center-width', title: 'Menu width (pixels)', min: 300, max: 520, step: 10, status: status.controlCenter, tracked, timers});
        addSettingSlider(ccAppearance, {settings, history, key: 'control-center-opacity', title: 'Surface opacity (%)', min: 50, max: 100, status: status.controlCenter, tracked, timers});
        addSettingSlider(ccAppearance, {settings, history, key: 'control-center-corner-radius', title: 'Corner radius (pixels)', min: 0, max: 40, status: status.controlCenter, tracked, timers});
        addSwitch(ccAppearance, {settings, history, key: 'control-center-animations', title: 'Animate menu',
            subtitle: 'GNOME reduced motion always takes precedence.', status: status.controlCenter});

        const controlGroup = makeGroup(controlCenter, 'Controls and order', 'Toggle controls on or off, then move enabled controls with the arrows. Wi-Fi and Bluetooth changes go through their system services and respect system permissions.');
        const ccLabels = {
            network: 'Wi-Fi', bluetooth: 'Bluetooth', volume: 'Volume', brightness: 'Brightness',
            battery: 'Battery', 'power-profile': 'Power Profile', 'dark-mode': 'Dark Mode',
            'night-light': 'Night Light', 'do-not-disturb': 'Do Not Disturb', airplane: 'Airplane Mode',
            media: 'Media Playback', recording: 'Screen Recording', focus: 'Focus Mode', performance: 'Aura Performance',
        };
        let controlRows = new Map();
        let controlSwitches = new Map();
        let syncingControlSwitches = false;
        const reorderRows = () => {
            const order = settings.get_strv('control-center-controls');
            const fullOrder = [...order, ...CONTROL_CENTER_CONTROLS.filter(id => !order.includes(id))];
            syncingControlSwitches = true;
            for (const [id, toggle] of controlSwitches)
                toggle.active = order.includes(id);
            syncingControlSwitches = false;
            for (const [id, row] of controlRows) {
                if (row.get_parent() === controlGroup) controlGroup.remove(row);
            }
            for (const id of fullOrder) {
                const row = controlRows.get(id);
                if (row) controlGroup.add(row);
            }
        };
        for (const id of CONTROL_CENTER_CONTROLS) {
            const row = new Adw.ActionRow({title: ccLabels[id]});
            const controls = settings.get_strv('control-center-controls');
            const toggle = new Gtk.Switch({active: controls.includes(id), valign: Gtk.Align.CENTER});
            toggle.connect('notify::active', () => {
                if (syncingControlSwitches) return;
                const next = settings.get_strv('control-center-controls').filter(value => value !== id);
                if (toggle.active) next.push(id);
                runSafely(() => history.apply({'control-center-controls': next}), status.controlCenter);
            });
            row.add_suffix(toggle);
            controlSwitches.set(id, toggle);
            row.activatable_widget = toggle;
            const up = new Gtk.Button({icon_name: 'go-up-symbolic', tooltip_text: 'Move control up', valign: Gtk.Align.CENTER});
            up.add_css_class('flat');
            const down = new Gtk.Button({icon_name: 'go-down-symbolic', tooltip_text: 'Move control down', valign: Gtk.Align.CENTER});
            down.add_css_class('flat');
            const move = delta => {
                const order = settings.get_strv('control-center-controls');
                const index = order.indexOf(id);
                const nextIndex = index + delta;
                if (index < 0 || nextIndex < 0 || nextIndex >= order.length) return;
                [order[index], order[nextIndex]] = [order[nextIndex], order[index]];
                runSafely(() => history.apply({'control-center-controls': order}), status.controlCenter);
            };
            up.connect('clicked', () => move(-1)); down.connect('clicked', () => move(1));
            row.add_suffix(up); row.add_suffix(down);
            controlRows.set(id, row);
        }
        connectTracked(settings, 'changed::control-center-controls', reorderRows, tracked);
        reorderRows();

        const layoutsGroup = makeGroup(controlCenter, 'Saved Control Center layouts');
        const layoutName = new Adw.EntryRow({title: 'Layout name'});
        layoutsGroup.add(layoutName);
        const saveLayout = new Gtk.Button({label: 'Save current layout', valign: Gtk.Align.CENTER});
        layoutName.add_suffix(saveLayout);
        saveLayout.connect('clicked', () => runSafely(() => {
            const saved = saveControlCenterLayout(settings.get_string('control-center-saved-layouts'),
                layoutName.text.trim(), settings.get_strv('control-center-controls'), settings.get_string('control-center-layout'), {
                    position: settings.get_string('control-center-position'),
                    controlSize: settings.get_string('control-center-control-size'),
                    width: settings.get_int('control-center-width'), opacity: settings.get_int('control-center-opacity'),
                    cornerRadius: settings.get_int('control-center-corner-radius'),
                    animations: settings.get_boolean('control-center-animations'),
                });
            history.apply({'control-center-saved-layouts': saved});
            layoutName.set_text(''); setStatus(status.controlCenter, 'Control Center layout saved.');
        }, status.controlCenter));
        const layoutDocument = new Gtk.StringList();
        const selectedLayout = new Adw.ComboRow({title: 'Saved layout', model: layoutDocument});
        layoutsGroup.add(selectedLayout);
        const layoutActions = new Adw.ActionRow({title: 'Restore or remove the selected layout'});
        const applyLayout = new Gtk.Button({label: 'Apply', valign: Gtk.Align.CENTER});
        const removeLayout = new Gtk.Button({label: 'Delete', valign: Gtk.Align.CENTER});
        applyLayout.add_css_class('flat'); removeLayout.add_css_class('flat');
        layoutActions.add_suffix(applyLayout); layoutActions.add_suffix(removeLayout); layoutsGroup.add(layoutActions);
        const refreshLayouts = () => {
            const parsed = validateControlCenterLayouts(settings.get_string('control-center-saved-layouts'));
            const names = parsed.valid ? parsed.value.layouts.map(layout => layout.name) : [];
            layoutDocument.splice(0, layoutDocument.get_n_items(), names);
            if (names.length === 0) selectedLayout.selected = Gtk.INVALID_LIST_POSITION;
            else if (selectedLayout.selected >= names.length) selectedLayout.selected = 0;
            applyLayout.sensitive = names.length > 0; removeLayout.sensitive = names.length > 0;
        };
        connectTracked(settings, 'changed::control-center-saved-layouts', refreshLayouts, tracked);
        refreshLayouts();
        applyLayout.connect('clicked', () => runSafely(() => {
            const saved = validateControlCenterLayouts(settings.get_string('control-center-saved-layouts')).value.layouts[selectedLayout.selected];
            if (saved) {
                const changes = {'control-center-controls': saved.controls, 'control-center-layout': saved.style};
                const keys = {position: 'control-center-position', controlSize: 'control-center-control-size',
                    width: 'control-center-width', opacity: 'control-center-opacity', cornerRadius: 'control-center-corner-radius',
                    animations: 'control-center-animations'};
                for (const [field, key] of Object.entries(keys)) {
                    if (Object.hasOwn(saved.appearance ?? {}, field)) changes[key] = saved.appearance[field];
                }
                history.apply(changes);
            }
        }, status.controlCenter));
        removeLayout.connect('clicked', () => runSafely(() => {
            const parsed = validateControlCenterLayouts(settings.get_string('control-center-saved-layouts'));
            parsed.value.layouts.splice(selectedLayout.selected, 1);
            history.apply({'control-center-saved-layouts': JSON.stringify(parsed.value)});
        }, status.controlCenter));
        const ccAvailability = makeGroup(controlCenter, 'System permissions and availability');
        makeActionRow(ccAvailability, 'System permissions', 'All Wi-Fi, Bluetooth, and power changes use desktop D-Bus services. Aura does not request elevated access or bypass authorization. Hardware-only airplane-mode blocks remain in force.');

        const command = makePage(window, 'Command', 'system-search-symbolic', 'A fast local palette for applications, settings, windows, workspaces, themes, saved profiles and focus timers. Aura does not save search history or execute typed text.');
        const commandGroup = makeGroup(command, 'Palette');
        status.command = addStatus(commandGroup);
        addSwitch(commandGroup, {settings, history, key: 'command-enabled', title: 'Enable Aura Command', status: status.command});
        const commandShortcut = new Adw.EntryRow({title: 'Open palette shortcut'});
        commandShortcut.set_text(settings.get_strv('toggle-command')[0] ?? '');
        commandShortcut.connect('changed', row => {
            const value = row.text;
            if (!validateConfig({commandShortcut: value}).valid) {
                row.add_css_class('error'); setStatus(status.command, 'Enter a valid GTK accelerator.', true); return;
            }
            row.remove_css_class('error'); runSafely(() => history.apply({'toggle-command': [value]}), status.command);
        });
        connectTracked(settings, 'changed::toggle-command', () => commandShortcut.set_text(settings.get_strv('toggle-command')[0] ?? ''), tracked);
        commandGroup.add(commandShortcut); addResetSuffix(commandShortcut, history, ['toggle-command'], status.command);
        addSettingSlider(commandGroup, {settings, history, key: 'command-width', title: 'Palette width (pixels)', min: 480, max: 900, step: 20, status: status.command, tracked, timers});
        addSettingSlider(commandGroup, {settings, history, key: 'command-opacity', title: 'Surface opacity (%)', min: 50, max: 100, status: status.command, tracked, timers});
        addSettingSlider(commandGroup, {settings, history, key: 'command-corner-radius', title: 'Corner radius (pixels)', min: 0, max: 40, status: status.command, tracked, timers});
        addSwitch(commandGroup, {settings, history, key: 'command-animations', title: 'Animate palette', subtitle: 'GNOME reduced motion always takes precedence.', status: status.command});
        addSwitch(commandGroup, {settings, history, key: 'command-file-search', title: 'Search GNOME providers for files',
            subtitle: 'Off by default. When enabled, Aura queries only the providers enabled in GNOME Search settings, and only for “file …” searches.', status: status.command});

        const actionGroup = makeGroup(command, 'Authorized commands and project folders', 'Commands launch installed desktop applications only after explicit authorization. Project shortcuts open local folders with the default file manager.');
        const actionName = new Adw.EntryRow({title: 'Command name'});
        const appDesktopId = new Adw.EntryRow({title: 'Installed application ID (example.desktop)'});
        const authorizeCommand = new Gtk.CheckButton({label: 'I authorize this application launch', valign: Gtk.Align.CENTER});
        const addCommandRow = new Adw.ActionRow({title: 'Add authorized desktop application'});
        const addCommandButton = new Gtk.Button({label: 'Add', valign: Gtk.Align.CENTER});
        addCommandButton.add_css_class('suggested-action'); addCommandRow.add_suffix(authorizeCommand); addCommandRow.add_suffix(addCommandButton);
        [actionName, appDesktopId, addCommandRow].forEach(row => actionGroup.add(row));
        const projectName = new Adw.EntryRow({title: 'Project shortcut name'});
        const projectPath = new Adw.EntryRow({title: 'Absolute local project folder path'});
        const addProjectRow = new Adw.ActionRow({title: 'Add project folder shortcut'});
        const addProjectButton = new Gtk.Button({label: 'Add', valign: Gtk.Align.CENTER});
        addProjectButton.add_css_class('suggested-action'); addProjectRow.add_suffix(addProjectButton);
        actionGroup.add(projectName); actionGroup.add(projectPath); actionGroup.add(addProjectRow);
        const savedActions = makeGroup(command, 'Saved actions');
        const savedActionRows = [];
        const refreshActions = () => {
            for (const row of savedActionRows) savedActions.remove(row);
            savedActionRows.length = 0;
            const parsed = validateCommandDocument(settings.get_string('command-documents'));
            if (!parsed.valid) { setStatus(status.command, parsed.errors.join('; '), true); return; }
            const records = [
                ...parsed.value.commands.map((item, index) => ({name: item.name, subtitle: `Authorized app: ${item.desktopId}`, remove: () => {
                    const next = {...parsed.value, commands: parsed.value.commands.filter((_, itemIndex) => itemIndex !== index)};
                    history.apply({'command-documents': JSON.stringify(next)});
                }})),
                ...parsed.value.projects.map((item, index) => ({name: item.name, subtitle: `Folder: ${item.path}`, remove: () => {
                    const next = {...parsed.value, projects: parsed.value.projects.filter((_, itemIndex) => itemIndex !== index)};
                    history.apply({'command-documents': JSON.stringify(next)});
                }})),
            ];
            for (const item of records) {
                const row = new Adw.ActionRow({title: item.name, subtitle: item.subtitle});
                const remove = new Gtk.Button({label: 'Remove', valign: Gtk.Align.CENTER});
                remove.add_css_class('flat'); remove.connect('clicked', () => runSafely(item.remove, status.command));
                row.add_suffix(remove); savedActions.add(row); savedActionRows.push(row);
            }
            if (!records.length) savedActionRows.push(makeActionRow(savedActions, 'No saved actions', 'Add a desktop app command or local project folder above.'));
        };
        const saveAction = (commands, projects) => runSafely(() => {
            const document = JSON.stringify({version: 1, commands, projects});
            const validated = validateCommandDocument(document);
            if (!validated.valid) throw new TypeError(validated.errors.join('; '));
            history.apply({'command-documents': document});
            refreshActions();
        }, status.command, 'Saved.');
        addCommandButton.connect('clicked', () => {
            if (!authorizeCommand.active) { setStatus(status.command, 'Explicit authorization is required before adding this command.', true); return; }
            const parsed = validateCommandDocument(settings.get_string('command-documents'));
            if (!parsed.valid) { setStatus(status.command, parsed.errors.join('; '), true); return; }
            saveAction([...parsed.value.commands, {name: actionName.text, desktopId: appDesktopId.text, authorized: true}], parsed.value.projects);
            actionName.set_text(''); appDesktopId.set_text(''); authorizeCommand.active = false;
        });
        addProjectButton.connect('clicked', () => {
            const parsed = validateCommandDocument(settings.get_string('command-documents'));
            if (!parsed.valid) { setStatus(status.command, parsed.errors.join('; '), true); return; }
            saveAction(parsed.value.commands, [...parsed.value.projects, {name: projectName.text, path: projectPath.text}]);
            projectName.set_text(''); projectPath.set_text('');
        });
        connectTracked(settings, 'changed::command-documents', refreshActions, tracked);
        refreshActions();
        const commandSafety = makeGroup(command, 'Privacy and safety');
        makeActionRow(commandSafety, 'Search privacy', 'Aura stores no search history. GNOME search providers load only when enabled here and the query begins with “file ”. Palette text is parsed locally; no shell is invoked.');

        const layouts = makePage(window, 'Layouts', 'view-grid-symbolic', 'Dock, Panel, Island, Control Center, and Command placement are configured on their own pages. Saved profiles capture the complete supported layout and appearance.');
        const layoutInfo = makeGroup(layouts, 'Current arrangement');
        const dockLayoutSummary = makeActionRow(layoutInfo, 'Dock', '');
        const panelLayoutSummary = makeActionRow(layoutInfo, 'Panel', '');
        const updateLayoutSummary = () => {
            const positions = ['Top', 'Bottom', 'Left', 'Right'];
            dockLayoutSummary.subtitle = `${positions[settings.get_int('dock-position')] ?? 'Bottom'} · ${settings.get_string('dock-layout')} · monitor ${settings.get_int('dock-monitor')}`;
            panelLayoutSummary.subtitle = `Top · ${settings.get_string('panel-style')}`;
        };
        updateLayoutSummary();
        connectTracked(settings, 'changed', updateLayoutSummary, tracked);
        const presetsInfo = makeGroup(layouts, 'Layout presets');
        makeActionRow(presetsInfo, 'Use Profiles to save and restore layouts', 'Aura does not ship fixed layout presets in this milestone.');

        const widgets = makePage(window, 'Widgets', 'view-app-grid-symbolic', 'Drag widgets with the Move handle and resize from the lower right after using the edit shortcut. Resource reads pause outside the desktop and stop when widgets are disabled.');
        const widgetsGroup = makeGroup(widgets, 'Desktop widgets');
        status.widgets = addStatus(widgetsGroup);
        addSwitch(widgetsGroup, {settings, history, key: 'widgets-enabled', title: 'Enable Aura Widgets', status: status.widgets});
        let widgetSwitchSync = false;
        for (const id of WIDGET_IDS) {
            const row = new Adw.SwitchRow({title: id === 'cpu' ? 'CPU usage' : id === 'memory' ? 'Memory usage' : id[0].toUpperCase() + id.slice(1)});
            const enabled = new Gtk.Switch({active: settings.get_strv('widget-ids').includes(id), valign: Gtk.Align.CENTER});
            row.add_suffix(enabled); row.activatable_widget = enabled; widgetsGroup.add(row);
            enabled.connect('notify::active', () => {
                if (widgetSwitchSync) return;
                const ids = settings.get_strv('widget-ids').filter(value => value !== id);
                if (enabled.active) ids.push(id);
                runSafely(() => history.apply({'widget-ids': WIDGET_IDS.filter(value => ids.includes(value))}), status.widgets);
            });
            connectTracked(settings, 'changed::widget-ids', () => {
                widgetSwitchSync = true; enabled.active = settings.get_strv('widget-ids').includes(id); widgetSwitchSync = false;
            }, tracked);
        }
        for (const [key, title, min, max, step] of [
            ['widget-opacity', 'Surface opacity (%)', 50, 100, 1], ['widget-corner-radius', 'Corner radius (pixels)', 0, 40, 1],
            ['widget-sample-interval', 'CPU and memory sample interval (seconds)', 2, 30, 1],
        ]) addSettingSlider(widgetsGroup, {settings, history, key, title, min, max, step, status: status.widgets, tracked, timers});
        const widgetShortcut = new Adw.EntryRow({title: 'Position edit shortcut'});
        widgetShortcut.set_text(settings.get_strv('widget-edit-shortcut')[0] ?? '');
        widgetShortcut.connect('changed', row => {
            const value = row.text;
            if (!validateConfig({widgetEditShortcut: value}).valid) { setStatus(status.widgets, 'Enter a valid GTK accelerator.', true); return; }
            runSafely(() => history.apply({'widget-edit-shortcut': [value]}), status.widgets);
        });
        connectTracked(settings, 'changed::widget-edit-shortcut', () => widgetShortcut.set_text(settings.get_strv('widget-edit-shortcut')[0] ?? ''), tracked);
        widgetsGroup.add(widgetShortcut);
        const resetWidgetLayout = new Gtk.Button({label: 'Reset widget positions and sizes'});
        resetWidgetLayout.connect('clicked', () => runSafely(() => history.apply({'widget-layout': ''}), status.widgets,
            'Widget layout restored to its defaults.'));
        widgetsGroup.add(resetWidgetLayout);
        const notesGroup = makeGroup(widgets, 'Private local notes');
        const notesEditor = new Gtk.TextView({wrap_mode: Gtk.WrapMode.WORD_CHAR, monospace: false, left_margin: 8, right_margin: 8});
        notesEditor.buffer.text = settings.get_string('widget-notes');
        const notesScroll = new Gtk.ScrolledWindow({min_content_height: 120, child: notesEditor});
        notesGroup.add(notesScroll);
        const saveNotes = new Gtk.Button({label: 'Save notes'});
        saveNotes.connect('clicked', () => runSafely(() => history.apply({'widget-notes': notesEditor.buffer.text.slice(0, 8192)}), status.widgets,
            'Notes saved locally.'));
        notesGroup.add(saveNotes);

        const snap = makePage(window, 'Snap', 'view-fullscreen-symbolic', 'Aura Snap uses Mutter window operations for explicitly requested keyboard placement. Automatic placement is opt-in and only affects normal, movable windows created while Snap is active.');
        const snapGroup = makeGroup(snap, 'Window placement');
        status.snap = addStatus(snapGroup);
        addSwitch(snapGroup, {settings, history, key: 'snap-enabled', title: 'Enable Aura Snap', status: status.snap});
        addSettingSlider(snapGroup, {settings, history, key: 'snap-gap', title: 'Window gap (pixels)', min: 0, max: 64, step: 2, status: status.snap, tracked, timers});
        addSwitch(snapGroup, {settings, history, key: 'snap-auto-tile', title: 'Auto-tile new windows',
            subtitle: 'Off by default. New normal windows alternate between left and right halves.', status: status.snap});
        const snapLabels = ['Left half', 'Right half', 'Top half', 'Bottom half', 'Top left', 'Top right', 'Bottom left', 'Bottom right'];
        for (const [index, id] of SNAP_LAYOUT_IDS.entries()) {
            const key = `snap-${id}`;
            const row = new Adw.EntryRow({title: `${snapLabels[index]} shortcut`});
            row.set_text(settings.get_strv(key)[0] ?? '');
            row.connect('changed', input => {
                const value = input.text;
                if (!validateConfig({snapShortcuts: SNAP_LAYOUT_IDS.map((snapId, slot) => slot === index ? value : settings.get_strv(`snap-${snapId}`)[0] ?? 'null')}).valid) {
                    setStatus(status.snap, 'Enter a valid GTK accelerator.', true); return;
                }
                runSafely(() => history.apply({[key]: [value]}), status.snap);
            });
            connectTracked(settings, `changed::${key}`, () => row.set_text(settings.get_strv(key)[0] ?? ''), tracked);
            snapGroup.add(row);
        }
        const floatShortcut = new Adw.EntryRow({title: 'Floating mode shortcut'});
        floatShortcut.set_text(settings.get_strv('snap-float')[0] ?? '');
        floatShortcut.connect('changed', row => {
            if (validateConfig({snapFloatShortcut: row.text}).valid)
                runSafely(() => history.apply({'snap-float': [row.text]}), status.snap);
            else setStatus(status.snap, 'Enter a valid GTK accelerator.', true);
        });
        connectTracked(settings, 'changed::snap-float', () => floatShortcut.set_text(settings.get_strv('snap-float')[0] ?? ''), tracked);
        snapGroup.add(floatShortcut);
        makeActionRow(makeGroup(snap, 'Mutter integration'), 'Safe behavior', 'Aura Snap does not replace Mutter or bypass Wayland restrictions. Dialogs, fullscreen windows, and windows that refuse user moves or resizes are left alone.');

        const spaces = makePage(window, 'Spaces', 'workspace-switcher-symbolic', 'Profiles name groups of existing numbered workspaces, launch configured application groups on request, and place matching normal windows. GNOME Shell 51 does not expose a supported API for renaming workspaces.');
        const spacesGroup = makeGroup(spaces, 'Workspace profiles');
        status.spaces = addStatus(spacesGroup);
        addSwitch(spacesGroup, {settings, history, key: 'spaces-enabled', title: 'Enable Aura Spaces', status: status.spaces});
        const spacesDocument = () => validateSpacesDocument(settings.get_string('spaces-profiles'));
        const spacesProfileNames = new Gtk.StringList();
        const activeProfile = new Adw.ComboRow({title: 'Active profile', model: spacesProfileNames});
        spacesGroup.add(activeProfile);
        let syncingSpaces = false;
        const refreshSpaces = () => {
            const parsed = spacesDocument();
            if (!parsed.valid) { setStatus(status.spaces, parsed.errors.join('; '), true); return; }
            spacesProfileNames.splice(0, spacesProfileNames.get_n_items(), parsed.value.profiles.map(item => item.name));
            const index = parsed.value.profiles.findIndex(item => item.name === settings.get_string('spaces-active-profile'));
            syncingSpaces = true; activeProfile.selected = Math.max(index, 0); syncingSpaces = false;
        };
        activeProfile.connect('notify::selected', () => {
            if (syncingSpaces) return;
            const profile = spacesDocument().value?.profiles[activeProfile.selected];
            if (profile) runSafely(() => history.apply({'spaces-active-profile': profile.name}), status.spaces, 'Workspace profile applied.');
        });
        connectTracked(settings, 'changed::spaces-profiles', refreshSpaces, tracked);
        connectTracked(settings, 'changed::spaces-active-profile', refreshSpaces, tracked);
        refreshSpaces();
        const spacesEditor = new Gtk.TextView({monospace: true, wrap_mode: Gtk.WrapMode.WORD_CHAR, left_margin: 8, right_margin: 8});
        spacesEditor.buffer.text = settings.get_string('spaces-profiles');
        const spacesScroll = new Gtk.ScrolledWindow({min_content_height: 220, child: spacesEditor});
        const editorGroup = makeGroup(spaces, 'Declarative profile editor', 'Edit workspace labels, app groups, and application-ID placement rules. Invalid JSON is rejected without changing the saved profiles.');
        editorGroup.add(spacesScroll);
        const applySpaces = new Gtk.Button({label: 'Validate and save profile JSON'});
        applySpaces.connect('clicked', () => runSafely(() => {
            const candidate = spacesEditor.buffer.text;
            const parsed = validateSpacesDocument(candidate);
            if (!parsed.valid) throw new TypeError(parsed.errors.join('; '));
            const active = parsed.value.profiles.some(item => item.name === settings.get_string('spaces-active-profile')) ?
                settings.get_string('spaces-active-profile') : parsed.value.profiles[0].name;
            history.apply({'spaces-profiles': candidate, 'spaces-active-profile': active});
        }, status.spaces, 'Workspace profiles saved.'));
        editorGroup.add(applySpaces);
        const ioGroup = makeGroup(spaces, 'Profile import and export', 'Aura Spaces profiles use bounded, validated declarative JSON.');
        const importSpaces = new Gtk.Button({label: 'Import JSON'});
        const exportSpaces = new Gtk.Button({label: 'Export JSON'});
        const ioRow = new Adw.ActionRow({title: 'Transfer workspace profiles'});
        ioRow.add_suffix(importSpaces); ioRow.add_suffix(exportSpaces); ioGroup.add(ioRow);
        importSpaces.connect('clicked', () => chooseJsonFile(window, Gtk.FileChooserAction.OPEN, 'Import Aura Spaces profiles', 'Import', file => runSafely(() => {
            const imported = readLocalJson(file, 32768);
            const parsed = validateSpacesDocument(imported);
            if (!parsed.valid) throw new TypeError(parsed.errors.join('; '));
            const active = parsed.value.profiles[0].name;
            history.apply({'spaces-profiles': JSON.stringify(parsed.value), 'spaces-active-profile': active});
            spacesEditor.buffer.text = JSON.stringify(parsed.value, null, 2);
        }, status.spaces, 'Workspace profiles imported.')));
        exportSpaces.connect('clicked', () => chooseJsonFile(window, Gtk.FileChooserAction.SAVE, 'Export Aura Spaces profiles', 'Export', file => runSafely(() => {
            const parsed = spacesDocument();
            if (!parsed.valid) throw new TypeError(parsed.errors.join('; '));
            file.replace_contents(new TextEncoder().encode(JSON.stringify(parsed.value, null, 2)), null, false,
                Gio.FileCreateFlags.REPLACE_DESTINATION, null);
        }, status.spaces, 'Workspace profiles exported.')));
        const spacesLimits = makeGroup(spaces, 'Mutter behavior');
        makeActionRow(spacesLimits, 'Workspace names and creation', 'Profile labels are stored by Aura for presentation. Aura does not rename or delete native workspaces; placement rules outside the current workspace count are skipped.');

        const animations = makePage(window, 'Animations', 'preferences-desktop-effects-symbolic', 'Aura honors GNOME’s reduced-motion preference. A zero-duration override disables Aura transitions.');
        const animationGroup = makeGroup(animations, 'Motion');
        status.animations = addStatus(animationGroup);
        const animationScale = Gtk.Scale.new_with_range(Gtk.Orientation.HORIZONTAL, 0, 500, 10);
        animationScale.set_draw_value(true);
        animationScale.set_value_pos(Gtk.PositionType.RIGHT);
        animationScale.set_width_request(220);
        animationScale.set_value(settings.get_int('performance-animation-duration') < 0 ?
            PROFILE_DURATIONS[settings.get_string('performance-profile')] : settings.get_int('performance-animation-duration'));
        const animationRow = makeActionRow(animationGroup, 'Aura animation duration', 'Milliseconds; Reset returns to the selected performance profile.');
        animationRow.add_suffix(animationScale);
        let animationSource = 0;
        let animationUpdating = false;
        const animationReset = new Gtk.Button({label: 'Reset', valign: Gtk.Align.CENTER});
        animationReset.add_css_class('flat');
        animationReset.connect('clicked', () => {
            if (animationSource) {
                GLib.source_remove(animationSource);
                timers.delete(animationSource);
                animationSource = 0;
            }
            runSafely(() => history.reset(['performance-animation-duration']), status.animations,
                'Animation duration now follows the performance profile.');
        });
        animationRow.add_suffix(animationReset);
        animationScale.connect('value-changed', () => {
            if (animationUpdating)
                return;
            if (animationSource) {
                GLib.source_remove(animationSource);
                timers.delete(animationSource);
            }
            animationSource = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 180, () => {
                timers.delete(animationSource);
                animationSource = 0;
                runSafely(() => history.apply({'performance-animation-duration': Math.round(animationScale.get_value())}), status.animations);
                return GLib.SOURCE_REMOVE;
            });
            timers.add(animationSource);
        });
        connectTracked(settings, 'changed::performance-animation-duration', () => {
            const value = settings.get_int('performance-animation-duration');
            animationUpdating = true;
            animationScale.set_value(value < 0 ? PROFILE_DURATIONS[settings.get_string('performance-profile')] : value);
            animationUpdating = false;
        }, tracked);
        connectTracked(settings, 'changed::performance-profile', () => {
            if (settings.get_int('performance-animation-duration') < 0) {
                animationUpdating = true;
                animationScale.set_value(PROFILE_DURATIONS[settings.get_string('performance-profile')]);
                animationUpdating = false;
            }
        }, tracked);
        const desktopSettings = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
        const motionStatus = makeActionRow(animationGroup, 'GNOME reduced motion', desktopSettings.get_boolean('enable-animations') ?
            'GNOME animations are enabled.' : 'GNOME animations are disabled; Aura transitions are disabled too.');
        connectTracked(desktopSettings, 'changed::enable-animations', () => {
            motionStatus.subtitle = desktopSettings.get_boolean('enable-animations') ?
                'GNOME animations are enabled.' : 'GNOME animations are disabled; Aura transitions are disabled too.';
        }, tracked);

        const modules = makePage(window, 'Modules', 'applications-system-symbolic', 'Only modules implemented in this build are configurable.');
        const enabledModules = makeGroup(modules, 'Available modules');
        status.modules = addStatus(enabledModules);
        addSwitch(enabledModules, {settings, history, key: 'dock-enabled', title: 'Aura Dock', subtitle: 'Favorites, running applications, and edge placement.', status: status.modules});
        addSwitch(enabledModules, {settings, history, key: 'panel-enabled', title: 'Aura Panel', subtitle: 'Styles the native top panel and optional Aura indicators.', status: status.modules});
        addSwitch(enabledModules, {settings, history, key: 'island-enabled', title: 'Aura Island', subtitle: 'Contextual activity surface and media controls.', status: status.modules});
        addSwitch(enabledModules, {settings, history, key: 'control-center-enabled', title: 'Aura Control Center', subtitle: 'System controls backed by GNOME and desktop services.', status: status.modules});
        addSwitch(enabledModules, {settings, history, key: 'command-enabled', title: 'Aura Command', subtitle: 'Keyboard-first search, app launch, settings, profiles, windows, and focus timers.', status: status.modules});
        addSwitch(enabledModules, {settings, history, key: 'widgets-enabled', title: 'Aura Widgets', subtitle: 'Clock, calendar, battery, resources, media, notes, and focus widgets.', status: status.modules});
        addSwitch(enabledModules, {settings, history, key: 'snap-enabled', title: 'Aura Snap', subtitle: 'Keyboard-driven Mutter window placement and optional auto-tiling.', status: status.modules});
        addSwitch(enabledModules, {settings, history, key: 'spaces-enabled', title: 'Aura Spaces', subtitle: 'Workspace profiles, app groups, and placement rules.', status: status.modules});
        addSwitch(enabledModules, {settings, history, key: 'canvas-enabled', title: 'Aura Canvas', subtitle: 'Keyboard-driven layout preview and component ordering.', status: status.modules});
        addSwitch(enabledModules, {settings, history, key: 'context-enabled', title: 'Aura Context', subtitle: 'Application and workspace profile associations.', status: status.modules});
        addSwitch(enabledModules, {settings, history, key: 'focus-enabled', title: 'Aura Focus', subtitle: 'Shortcut-controlled notification focus sessions.', status: status.modules});
        addSwitch(enabledModules, {settings, history, key: 'edge-enabled', title: 'Aura Edge', subtitle: 'Hidden edge panel for configured app shortcuts.', status: status.modules});
        addSwitch(enabledModules, {settings, history, key: 'flow-enabled', title: 'Aura Flow', subtitle: 'Safe event-to-action desktop automations.', status: status.modules});
        addSwitch(enabledModules, {settings, history, key: 'morph-enabled', title: 'Aura Morph', subtitle: 'Short appearance transitions when built-in themes change.', status: status.modules});
        addSwitch(enabledModules, {settings, history, key: 'safe-enabled', title: 'Aura Safe', subtitle: 'Keep and restore a last-known-good configuration snapshot.', status: status.modules});
        addSwitch(enabledModules, {settings, history, key: 'adaptive-accent', title: 'Adaptive Colors', subtitle: 'Extract a local wallpaper accent only when the wallpaper changes.', status: status.modules});
        const innovations = makePage(window, 'Innovations', 'applications-system-symbolic', 'Configure Aura’s original productivity modules. Imported JSON is validated and never executed.');
        const canvasGroup = makeGroup(innovations, 'Aura Canvas');
        makeActionRow(canvasGroup, 'Layout preview', 'Open the visual preview with Super + Shift + C. Reorder supported surfaces there; open the Widgets editor to move and resize widget cards.');
        status.innovations = addStatus(canvasGroup);
        addAccelRow(canvasGroup, 'canvas-shortcut', 'Canvas shortcut');
        addJsonEditor(canvasGroup, 'canvas-layout', 'Component arrangement', validateCanvas, 'Move supported components in Canvas preview.');

        const contextGroup = makeGroup(innovations, 'Aura Context');
        addSwitch(contextGroup, {settings, history, key: 'context-auto-switch', title: 'Automatic profile switching', subtitle: 'Switch only when the focused app and workspace match a saved rule.', tracked, status: status.innovations});
        addJsonEditor(contextGroup, 'context-rules', 'Application and workspace rules', validateContext,
            'Schema: {"version":1,"rules":[{"appId":"org.gnome.Terminal.desktop","workspace":2,"profile":"Developer"}]}. Either appId or workspace may be omitted.');

        const focusGroup = makeGroup(innovations, 'Aura Focus');
        addSpin(focusGroup, {settings, history, key: 'focus-duration', title: 'Session duration', min: 1, max: 180, tracked, status: status.innovations});
        addAccelRow(focusGroup, 'focus-shortcut', 'Focus shortcut');
        addSwitch(focusGroup, {settings, history, key: 'focus-hide-widgets', title: 'Hide widgets during Focus', subtitle: 'Temporarily hides the desktop widget surface while notifications are suppressed.', tracked, status: status.innovations});

        const edgeGroup = makeGroup(innovations, 'Aura Edge');
        addAccelRow(edgeGroup, 'edge-shortcut', 'Edge panel shortcut');
        addJsonEditor(edgeGroup, 'edge-config', 'Edge panel shortcuts', validateEdge, 'Configure left or right edge and up to 12 installed application IDs with labels.');

        const flowGroup = makeGroup(innovations, 'Aura Flow');
        addJsonEditor(flowGroup, 'flow-rules', 'Automation rules', validateFlow,
            'Supported triggers: workspace-changed, window-focused, focus-ended. Actions: apply-profile, start-focus, stop-focus, set-theme. Example: {"version":1,"rules":[{"when":"window-focused","appId":"org.gnome.Terminal.desktop","action":"apply-profile","value":"Developer"}]}.');

        const morphGroup = makeGroup(innovations, 'Aura Morph');
        addSpin(morphGroup, {settings, history, key: 'morph-duration', title: 'Transition duration (ms)', min: 0, max: 500, step: 10, tracked, status: status.innovations});
        makeActionRow(morphGroup, 'Motion accessibility', 'Transitions are skipped whenever GNOME reduced motion is enabled.');
        const safeGroup = makeGroup(innovations, 'Aura Safe');
        makeActionRow(safeGroup, 'Recovery snapshot', 'Validated settings are saved locally. An invalid configuration change restores the last valid snapshot when available.');

        function addJsonEditor(group, key, title, validator, help) {
            const editor = new Gtk.TextView({monospace: true, wrap_mode: Gtk.WrapMode.WORD_CHAR, left_margin: 8, right_margin: 8});
            editor.buffer.text = settings.get_string(key);
            group.add(new Gtk.ScrolledWindow({min_content_height: 150, child: editor}));
            makeActionRow(group, title, help);
            const save = new Gtk.Button({label: 'Validate and save'});
            save.connect('clicked', () => runSafely(() => {
                const text = editor.buffer.text; const result = validator(text);
                if (!result.valid) throw new TypeError(result.errors.join('; '));
                history.apply({[key]: text});
            }, status.innovations, `${title} saved.`));
            group.add(save);
            const transfer = new Adw.ActionRow({title: `${title} JSON`});
            const importButton = new Gtk.Button({label: 'Import'});
            const exportButton = new Gtk.Button({label: 'Export'});
            transfer.add_suffix(importButton); transfer.add_suffix(exportButton); group.add(transfer);
            importButton.connect('clicked', () => chooseJsonFile(window, Gtk.FileChooserAction.OPEN, `Import ${title}`, 'Import', file =>
                runSafely(() => {
                    const limits = {'canvas-layout': 8192, 'context-rules': 16384, 'edge-config': 8192, 'flow-rules': 16384};
                    const text = readLocalJson(file, limits[key]);
                    const result = validator(text); if (!result.valid) throw new TypeError(result.errors.join('; '));
                    history.apply({[key]: text}); editor.buffer.text = text;
                }, status.innovations, `${title} imported.`)));
            exportButton.connect('clicked', () => chooseJsonFile(window, Gtk.FileChooserAction.SAVE, `Export ${title}`, 'Export', file =>
                runSafely(() => {
                    const text = editor.buffer.text; const result = validator(text);
                    if (!result.valid) throw new TypeError(result.errors.join('; '));
                    file.replace_contents(new TextEncoder().encode(JSON.stringify(result.value, null, 2)), null, false,
                        Gio.FileCreateFlags.REPLACE_DESTINATION, null);
                }, status.innovations, `${title} exported.`)));
            connectTracked(settings, `changed::${key}`, () => {
                if (editor.buffer.text !== settings.get_string(key)) editor.buffer.text = settings.get_string(key);
            }, tracked);
        }
        function addAccelRow(group, key, title) {
            const row = new Adw.EntryRow({title}); row.set_text(settings.get_strv(key)[0] ?? ''); group.add(row);
            row.connect('changed', () => {
                const accelerator = row.text;
                if (!validateConfig({commandShortcut: accelerator}).valid) return;
                runSafely(() => history.apply({[key]: [accelerator]}), status.innovations);
            });
            connectTracked(settings, `changed::${key}`, () => {
                const current = settings.get_strv(key)[0] ?? '';
                if (row.text !== current) row.set_text(current);
            }, tracked);
        }

        const performance = makePage(window, 'Performance', 'preferences-system-performance-symbolic', 'Profiles set efficient defaults. The individual controls remain editable afterwards.');
        const profileGroup = makeGroup(performance, 'Performance profile');
        status.performance = addStatus(profileGroup);
        const profilePicker = makeCombo(profileGroup, {title: 'Profile', values: PERFORMANCE_PROFILES,
            labels: ['Lite', 'Balanced', 'Ultra'], selected: PERFORMANCE_PROFILES.indexOf(settings.get_string('performance-profile')),
            status: status.performance, successMessage: 'Profile applied. Individual controls remain editable.', onChange: profile => {
            if (animationSource) {
                GLib.source_remove(animationSource);
                timers.delete(animationSource);
                animationSource = 0;
            }
            const changes = {'performance-profile': profile, 'performance-animation-duration': -1, 'performance-shadow-mode': 'profile'};
            if (profile === 'lite') {
                changes['adaptive-accent'] = false;
                changes['dock-magnify'] = false;
            }
            history.apply(changes);
        }});
        connectTracked(settings, 'changed::performance-profile', () => {
            const index = PERFORMANCE_PROFILES.indexOf(settings.get_string('performance-profile'));
            if (index >= 0 && profilePicker.selected !== index)
                profilePicker._auraSyncSelected(index);
        }, tracked);
        const shadowGroup = makeGroup(performance, 'Effects');
        addSettingCombo(shadowGroup, {settings, history, key: 'performance-shadow-mode', title: 'Shadows',
            values: ['profile', 'off', 'on'], labels: ['Profile default', 'Off', 'On'], status: status.performance, tracked});
        makeActionRow(shadowGroup, 'Real-time blur', 'Unavailable in the current native Shell renderer; no blur control is exposed.');
        makeActionRow(shadowGroup, 'Optional modules', 'Adaptive Colors is disabled when Lite is selected. Dock and Panel remain user-controlled core modules.');

        const profilesPage = makePage(window, 'Profiles', 'document-properties-symbolic', 'Save and restore named snapshots of supported Aura appearance, dock, panel, module, and performance settings.');
        const profileGroupUI = makeGroup(profilesPage, 'Desktop profiles');
        status.profiles = addStatus(profileGroupUI);
        const nameRow = new Adw.EntryRow({title: 'Profile name'});
        profileGroupUI.add(nameRow);
        const savedProfiles = settings.get_string('profiles-json');
        const profileList = parseProfilesJson(savedProfiles).value?.profiles ?? [];
        const profileNames = new Gtk.StringList();
        profileList.forEach(profile => profileNames.append(profile.name));
        const savedRow = new Adw.ComboRow({title: 'Saved profile', model: profileNames});
        savedRow.sensitive = profileList.length > 0;
        profileGroupUI.add(savedRow);
        const profileActions = new Gtk.Box({orientation: Gtk.Orientation.HORIZONTAL, spacing: 8,
            margin_top: 8, margin_bottom: 8, margin_start: 12, margin_end: 12});
        const saveProfileButton = new Gtk.Button({label: 'Save current'});
        const restoreProfileButton = new Gtk.Button({label: 'Restore selected'});
        const deleteProfileButton = new Gtk.Button({label: 'Delete selected'});
        restoreProfileButton.sensitive = deleteProfileButton.sensitive = profileList.length > 0;
        profileActions.append(saveProfileButton);
        profileActions.append(restoreProfileButton);
        profileActions.append(deleteProfileButton);
        profileGroupUI.add(profileActions);
        const refreshProfiles = () => {
            const parsed = parseProfilesJson(settings.get_string('profiles-json'));
            if (!parsed.valid) {
                setStatus(status.profiles, parsed.errors.join('; '), true);
                return;
            }
            const selectedName = parsed.value.profiles[savedRow.selected]?.name;
            const model = new Gtk.StringList();
            parsed.value.profiles.forEach(profile => model.append(profile.name));
            savedRow.model = model;
            const selectedIndex = parsed.value.profiles.findIndex(profile => profile.name === selectedName);
            savedRow.selected = Math.max(0, selectedIndex);
            savedRow.sensitive = parsed.value.profiles.length > 0;
            restoreProfileButton.sensitive = deleteProfileButton.sensitive = parsed.value.profiles.length > 0;
        };
        connectTracked(settings, 'changed::profiles-json', refreshProfiles, tracked);
        saveProfileButton.connect('clicked', () => runSafely(() => {
            const values = readStudioValues(settings);
            history.apply({'profiles-json': saveProfile(settings.get_string('profiles-json'), nameRow.text, values)});
            refreshProfiles();
        }, status.profiles, 'Desktop profile saved.'));
        restoreProfileButton.connect('clicked', () => runSafely(() => {
            const parsed = parseProfilesJson(settings.get_string('profiles-json'));
            const profile = parsed.value?.profiles[savedRow.selected];
            if (!profile) throw new Error('Select a saved profile first.');
            history.apply(profile.values);
        }, status.profiles, 'Profile restored.'));
        deleteProfileButton.connect('clicked', () => runSafely(() => {
            const parsed = parseProfilesJson(settings.get_string('profiles-json'));
            const profile = parsed.value?.profiles[savedRow.selected];
            if (!profile) throw new Error('Select a saved profile first.');
            history.apply({'profiles-json': deleteProfile(settings.get_string('profiles-json'), profile.name)});
        }, status.profiles, 'Profile deleted.'));

        const accessibility = makePage(window, 'Accessibility', 'preferences-desktop-accessibility-symbolic', 'Aura follows GNOME motion preferences and validates readable theme contrast.');
        const accessibilityGroup = makeGroup(accessibility, 'Accessible appearance');
        makeActionRow(accessibilityGroup, 'Contrast', 'Theme import and color changes require at least 4.5:1 text contrast, including translucent surfaces.');
        makeActionRow(accessibilityGroup, 'Reduced motion', 'Aura transitions follow GNOME Settings → Accessibility → Seeing → Reduce Animation.');
        makeActionRow(accessibilityGroup, 'Keyboard access', 'Dock launch buttons, shortcuts, and panel indicators are keyboard accessible.');

        const advanced = makePage(window, 'Advanced', 'preferences-other-symbolic', 'Configuration is stored in GSettings. Invalid theme and profile documents are rejected before changes are committed.');
        const recoveryGroup = makeGroup(advanced, 'Configuration recovery');
        status.advanced = addStatus(recoveryGroup);
        makeActionRow(recoveryGroup, 'Failed changes', 'Validated updates are applied atomically. If a write fails, Aura restores the preceding settings snapshot.');
        makeActionRow(recoveryGroup, 'History', 'Undo and redo are available in Overview for supported changes made during this Studio session.');
        addIndividualReset(recoveryGroup, history, status.advanced);
        addResetAll(recoveryGroup, history, window, status.advanced);

        const about = makePage(window, 'About', 'help-about-symbolic', 'Aura Desktop · Elegance without limits.');
        const aboutGroup = makeGroup(about, 'Aura Desktop');
        makeActionRow(aboutGroup, 'Version', `0.1.0 · ${this.metadata.uuid}`);
        makeActionRow(aboutGroup, 'Native integration', 'GNOME Shell extension with GTK4 and Libadwaita preferences. No daemon, telemetry, or third-party application theme injection.');
        makeActionRow(aboutGroup, 'Support status', 'Target GNOME Shell 51.1 and GJS 1.90.2. Visual and runtime verification must be performed in the Fedora target session.');

        // Keep refresh callbacks and short slider debounce sources scoped to this preferences window.
        updateHistoryButtons();
    }
}
