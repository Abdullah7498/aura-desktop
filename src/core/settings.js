import {validateConfig} from './config.js';
import {THEME_PRESETS} from './theme-presets.js';
import {exportThemeDocument, parseThemeJson} from './theme-config.js';

export function readSettings(settings) {
    return {
        dockPosition: ['top', 'bottom', 'left', 'right'][settings.get_int('dock-position')] ?? 'bottom',
        dockLayout: settings.get_string('dock-layout'),
        dockMonitor: settings.get_int('dock-monitor'),
        dockIconSize: settings.get_int('dock-icon-size'),
        dockAutohide: settings.get_boolean('dock-autohide'),
        dockIntelligentHide: settings.get_boolean('dock-intelligent-hide'),
        dockMagnify: settings.get_boolean('dock-magnify'),
        dockEnabled: settings.get_boolean('dock-enabled'),
        toggleDockShortcut: settings.get_strv('toggle-dock')[0] ?? '',
        panelStyle: settings.get_string('panel-style'),
        panelHeight: settings.get_int('panel-height'),
        panelMargin: settings.get_int('panel-margin'),
        panelShowWorkspaces: settings.get_boolean('panel-show-workspaces'),
        panelShowAppMenu: settings.get_boolean('panel-show-app-menu'),
        panelEnabled: settings.get_boolean('panel-enabled'),
        panelComponentOrder: settings.get_strv('panel-component-order'),
        performanceProfile: settings.get_string('performance-profile'),
        performanceAnimationDuration: settings.get_int('performance-animation-duration'),
        performanceShadowMode: settings.get_string('performance-shadow-mode'),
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
