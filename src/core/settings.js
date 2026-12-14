import {validateConfig} from './config.js';
import {THEME_PRESETS} from './theme-presets.js';
import {exportThemeDocument, parseThemeJson} from './theme-config.js';

export function readSettings(settings) {
    return {
        dockPosition: ['bottom', 'left', 'right'][settings.get_int('dock-position')] ?? 'bottom',
        dockIconSize: settings.get_int('dock-icon-size'),
        dockAutohide: settings.get_boolean('dock-autohide'),
        toggleDockShortcut: settings.get_strv('toggle-dock')[0] ?? '',
    };
}

export function validatedSettings(settings) {
    const result = validateConfig(readSettings(settings));
    if (!result.valid)
        throw new Error(`Invalid Aura settings: ${result.errors.join('; ')}`);
    return result.value;
}

export function readThemeDocument(settings) {
    const preset = settings.get_string('theme-preset');
    if (!Object.prototype.hasOwnProperty.call(THEME_PRESETS, preset))
        throw new Error(`Unknown Aura theme preset: ${preset}`);
    const appearance = settings.get_string('theme-appearance');
    const adaptiveAccent = settings.get_boolean('adaptive-accent');
    const saved = settings.get_string('theme-json');
    if (!saved)
        return exportThemeDocument(preset, appearance, adaptiveAccent);
    const parsed = parseThemeJson(saved);
    if (!parsed.valid)
        throw new Error(`Invalid saved theme: ${parsed.errors.join('; ')}`);
    if (parsed.value.preset !== preset)
        throw new Error('Saved theme preset does not match the selected preset');
    return {...parsed.value, appearance, adaptiveAccent};
}
