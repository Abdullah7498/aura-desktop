import {DEFAULTS, validateConfig, isValidShortcut} from './config.js';
import {THEME_PRESETS} from './theme-presets.js';
import {parseThemeJson} from './theme-config.js';
import {validateCanvas, validateContext, validateEdge, validateFlow} from './innovations-model.js';

export const STUDIO_SETTING_TYPES = Object.freeze({
    'dock-position': 'int', 'dock-layout': 'string', 'dock-monitor': 'int',
    'dock-icon-size': 'int', 'dock-autohide': 'boolean', 'dock-intelligent-hide': 'boolean',
    'dock-magnify': 'boolean', 'dock-enabled': 'boolean', 'toggle-dock': 'strv',
    'theme-preset': 'string', 'theme-appearance': 'string', 'adaptive-accent': 'boolean',
    'theme-json': 'string', 'panel-style': 'string', 'panel-height': 'int', 'panel-margin': 'int',
    'panel-show-workspaces': 'boolean', 'panel-show-app-menu': 'boolean', 'panel-enabled': 'boolean',
    'panel-component-order': 'strv', 'performance-profile': 'string',
    'performance-animation-duration': 'int', 'performance-shadow-mode': 'string',
    'profiles-json': 'string',
    'island-enabled': 'boolean', 'island-position': 'int', 'island-width': 'int', 'island-height': 'int',
    'island-shape': 'string', 'island-corner-radius': 'int', 'island-opacity': 'int',
    'island-animation-duration': 'int', 'island-display-duration': 'int',
    'island-mpris-enabled': 'boolean', 'island-volume-enabled': 'boolean',
    'island-brightness-enabled': 'boolean', 'island-battery-enabled': 'boolean',
    'island-bluetooth-enabled': 'boolean', 'island-timer-enabled': 'boolean',
    'island-notifications-enabled': 'boolean', 'island-recording-enabled': 'boolean',
    'toggle-island': 'strv',
    'island-priority-mpris': 'int', 'island-priority-volume': 'int',
    'island-priority-brightness': 'int', 'island-priority-battery': 'int',
    'island-priority-bluetooth': 'int', 'island-priority-timer': 'int',
    'island-priority-notifications': 'int', 'island-priority-recording': 'int',
    'control-center-enabled': 'boolean', 'control-center-position': 'string',
    'control-center-layout': 'string', 'control-center-width': 'int',
    'control-center-control-size': 'string',
    'control-center-opacity': 'int', 'control-center-corner-radius': 'int',
    'control-center-animations': 'boolean', 'control-center-controls': 'strv',
    'control-center-saved-layouts': 'string',
    'control-center-focus-mode': 'boolean', 'control-center-focus-restore-banners': 'boolean',
    'command-enabled': 'boolean', 'toggle-command': 'strv', 'command-width': 'int',
    'command-opacity': 'int', 'command-corner-radius': 'int', 'command-animations': 'boolean',
    'command-file-search': 'boolean', 'command-documents': 'string',
    'widgets-enabled': 'boolean', 'widget-ids': 'strv', 'widget-layout': 'string',
    'widget-opacity': 'int', 'widget-corner-radius': 'int', 'widget-sample-interval': 'int',
    'widget-notes': 'string', 'widget-edit-shortcut': 'strv',
    'snap-enabled': 'boolean', 'snap-gap': 'int', 'snap-auto-tile': 'boolean',
    'snap-left': 'strv', 'snap-right': 'strv', 'snap-top': 'strv', 'snap-bottom': 'strv',
    'snap-top-left': 'strv', 'snap-top-right': 'strv', 'snap-bottom-left': 'strv', 'snap-bottom-right': 'strv',
    'snap-float': 'strv',
    'spaces-enabled': 'boolean', 'spaces-profiles': 'string', 'spaces-active-profile': 'string',
    'canvas-enabled': 'boolean', 'canvas-layout': 'string', 'canvas-shortcut': 'strv',
    'context-enabled': 'boolean', 'context-auto-switch': 'boolean', 'context-rules': 'string',
    'focus-enabled': 'boolean', 'focus-duration': 'int', 'focus-hide-widgets': 'boolean', 'focus-shortcut': 'strv',
    'edge-enabled': 'boolean', 'edge-shortcut': 'strv', 'edge-config': 'string', 'flow-enabled': 'boolean', 'flow-rules': 'string',
    'morph-enabled': 'boolean', 'morph-duration': 'int', 'safe-enabled': 'boolean',
});

export const PROFILE_SETTING_KEYS = Object.freeze(
    Object.keys(STUDIO_SETTING_TYPES).filter(key => key !== 'profiles-json'));

const PROFILE_LIMIT = 12;
const HISTORY_LIMIT = 40;
const clone = value => JSON.parse(JSON.stringify(value));
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

function readKey(settings, key) {
    const type = STUDIO_SETTING_TYPES[key];
    if (type === 'boolean') return settings.get_boolean(key);
    if (type === 'int') return settings.get_int(key);
    if (type === 'strv') return settings.get_strv(key);
    return settings.get_string(key);
}

export function readStudioValues(settings, keys = Object.keys(STUDIO_SETTING_TYPES)) {
    return Object.fromEntries(keys.map(key => [key, readKey(settings, key)]));
}

function validType(key, value) {
    const type = STUDIO_SETTING_TYPES[key];
    if (type === 'boolean') return typeof value === 'boolean';
    if (type === 'int') return Number.isInteger(value);
    if (type === 'strv') return Array.isArray(value) && value.every(item => typeof item === 'string');
    return typeof value === 'string';
}

function configFields(values) {
    const positions = ['top', 'bottom', 'left', 'right'];
    const result = {};
    const mappings = {
        'dock-position': ['dockPosition', value => positions[value]],
        'dock-layout': ['dockLayout'], 'dock-monitor': ['dockMonitor'],
        'dock-icon-size': ['dockIconSize'], 'dock-autohide': ['dockAutohide'],
        'dock-intelligent-hide': ['dockIntelligentHide'], 'dock-magnify': ['dockMagnify'],
        'dock-enabled': ['dockEnabled'], 'toggle-dock': ['toggleDockShortcut', value => value[0] ?? ''],
        'panel-style': ['panelStyle'], 'panel-height': ['panelHeight'], 'panel-margin': ['panelMargin'],
        'panel-show-workspaces': ['panelShowWorkspaces'], 'panel-show-app-menu': ['panelShowAppMenu'],
        'panel-enabled': ['panelEnabled'], 'panel-component-order': ['panelComponentOrder'],
        'performance-profile': ['performanceProfile'],
        'performance-animation-duration': ['performanceAnimationDuration'],
        'performance-shadow-mode': ['performanceShadowMode'],
        'island-enabled': ['islandEnabled'],
        'island-position': ['islandPosition', value => ['top-center', 'top-left', 'top-right', 'bottom-center'][value]],
        'island-width': ['islandWidth'], 'island-height': ['islandHeight'], 'island-shape': ['islandShape'],
        'island-corner-radius': ['islandCornerRadius'], 'island-opacity': ['islandOpacity'],
        'island-animation-duration': ['islandAnimationDuration'], 'island-display-duration': ['islandDisplayDuration'],
        'island-mpris-enabled': ['islandMprisEnabled'], 'island-volume-enabled': ['islandVolumeEnabled'],
        'island-brightness-enabled': ['islandBrightnessEnabled'], 'island-battery-enabled': ['islandBatteryEnabled'],
        'island-bluetooth-enabled': ['islandBluetoothEnabled'], 'island-timer-enabled': ['islandTimerEnabled'],
        'island-notifications-enabled': ['islandNotificationsEnabled'], 'island-recording-enabled': ['islandRecordingEnabled'],
        'toggle-island': ['toggleIslandShortcut', value => value[0] ?? ''],
        'island-priority-mpris': ['islandPriorityMpris'], 'island-priority-volume': ['islandPriorityVolume'],
        'island-priority-brightness': ['islandPriorityBrightness'], 'island-priority-battery': ['islandPriorityBattery'],
        'island-priority-bluetooth': ['islandPriorityBluetooth'], 'island-priority-timer': ['islandPriorityTimer'],
        'island-priority-notifications': ['islandPriorityNotifications'], 'island-priority-recording': ['islandPriorityRecording'],
        'control-center-enabled': ['controlCenterEnabled'], 'control-center-position': ['controlCenterPosition'],
        'control-center-layout': ['controlCenterLayout'], 'control-center-width': ['controlCenterWidth'],
        'control-center-control-size': ['controlCenterControlSize'],
        'control-center-opacity': ['controlCenterOpacity'], 'control-center-corner-radius': ['controlCenterCornerRadius'],
        'control-center-animations': ['controlCenterAnimations'],
        'control-center-controls': ['controlCenterControls'], 'control-center-saved-layouts': ['controlCenterSavedLayouts'],
        'control-center-focus-mode': ['controlCenterFocusMode'],
        'control-center-focus-restore-banners': ['controlCenterFocusRestoreBanners'],
        'command-enabled': ['commandEnabled'], 'toggle-command': ['commandShortcut', value => value[0] ?? ''],
        'command-width': ['commandWidth'], 'command-opacity': ['commandOpacity'],
        'command-corner-radius': ['commandCornerRadius'], 'command-animations': ['commandAnimations'],
        'command-file-search': ['commandFileSearch'], 'command-documents': ['commandDocuments'],
        'widgets-enabled': ['widgetsEnabled'], 'widget-ids': ['widgetIds'], 'widget-layout': ['widgetLayout'],
        'widget-opacity': ['widgetOpacity'], 'widget-corner-radius': ['widgetCornerRadius'],
        'widget-sample-interval': ['widgetSampleInterval'], 'widget-notes': ['widgetNotes'],
        'widget-edit-shortcut': ['widgetEditShortcut', value => value[0] ?? ''],
        'snap-enabled': ['snapEnabled'], 'snap-gap': ['snapGap'], 'snap-auto-tile': ['snapAutoTile'],
        'snap-float': ['snapFloatShortcut', value => value[0] ?? ''],
        'spaces-enabled': ['spacesEnabled'], 'spaces-profiles': ['spacesProfiles'],
        'spaces-active-profile': ['spacesActiveProfile'],
    };
    for (const [key, [name, transform]] of Object.entries(mappings)) {
        if (Object.hasOwn(values, key))
            result[name] = transform ? transform(values[key]) : values[key];
    }
    const snapKeys = ['snap-left', 'snap-right', 'snap-top', 'snap-bottom', 'snap-top-left', 'snap-top-right', 'snap-bottom-left', 'snap-bottom-right'];
    if (snapKeys.some(key => Object.hasOwn(values, key)))
        result.snapShortcuts = snapKeys.map((key, index) => Object.hasOwn(values, key) ? values[key][0] ?? '' : DEFAULTS.snapShortcuts[index]);
    return result;
}

export function validateStudioValues(values) {
    const errors = [];
    if (!values || typeof values !== 'object' || Array.isArray(values))
        return {valid: false, errors: ['configuration must be an object']};
    for (const [key, value] of Object.entries(values)) {
        if (!Object.hasOwn(STUDIO_SETTING_TYPES, key)) {
            errors.push(`Unsupported setting: ${key}`);
            continue;
        }
        if (!validType(key, value))
            errors.push(`${key} has the wrong value type`);
    }
    const layout = validateConfig(configFields(values));
    errors.push(...layout.errors);
    if (Object.hasOwn(values, 'theme-preset') && !Object.hasOwn(THEME_PRESETS, values['theme-preset']))
        errors.push('theme-preset must name a built-in Aura theme');
    if (Object.hasOwn(values, 'theme-appearance') && !['system', 'light', 'dark'].includes(values['theme-appearance']))
        errors.push('theme-appearance must be system, light, or dark');
    if (Object.hasOwn(values, 'theme-json') && values['theme-json']) {
        const parsed = parseThemeJson(values['theme-json']);
        if (!parsed.valid)
            errors.push(...parsed.errors.map(error => `theme-json: ${error}`));
        else if (values['theme-preset'] && parsed.value.preset !== values['theme-preset'])
            errors.push('theme-json preset must match theme-preset');
    }
    if (Object.hasOwn(values, 'profiles-json') && values['profiles-json']) {
        const parsed = parseProfilesJson(values['profiles-json']);
        if (!parsed.valid)
            errors.push(...parsed.errors.map(error => `profiles-json: ${error}`));
    }
    for (const [key, validate] of [['canvas-layout', validateCanvas], ['context-rules', validateContext],
        ['edge-config', validateEdge], ['flow-rules', validateFlow]]) {
        if (Object.hasOwn(values, key)) {
            const result = validate(values[key]);
            if (!result.valid) errors.push(...result.errors.map(error => `${key}: ${error}`));
        }
    }
    if (Object.hasOwn(values, 'focus-duration') && (values['focus-duration'] < 1 || values['focus-duration'] > 180))
        errors.push('focus-duration must be an integer from 1 to 180');
    if (Object.hasOwn(values, 'morph-duration') && (values['morph-duration'] < 0 || values['morph-duration'] > 500))
        errors.push('morph-duration must be an integer from 0 to 500');
    for (const key of ['canvas-shortcut', 'focus-shortcut', 'edge-shortcut']) {
        if (Object.hasOwn(values, key) && (!Array.isArray(values[key]) || values[key].length !== 1 || !isValidShortcut(values[key][0])))
            errors.push(`${key} must contain one valid GTK accelerator`);
    }
    return {valid: errors.length === 0, errors};
}

export function parseProfilesJson(text) {
    try {
        if (typeof text !== 'string' || text.length > 65536)
            return {valid: false, errors: ['profiles must be JSON no larger than 64 KiB'], value: null};
        if (text === '')
            return {valid: true, errors: [], value: {version: 1, profiles: []}};
        const value = JSON.parse(text);
        const errors = [];
        if (!value || typeof value !== 'object' || Array.isArray(value) || value.version !== 1 || !Array.isArray(value.profiles))
            return {valid: false, errors: ['profiles document must contain version 1 and a profiles array'], value: null};
        for (const key of Object.keys(value)) {
            if (!['version', 'profiles'].includes(key))
                errors.push(`profiles.${key} is not supported`);
        }
        if (value.profiles.length > PROFILE_LIMIT)
            errors.push(`no more than ${PROFILE_LIMIT} profiles can be saved`);
        const names = new Set();
        for (const [index, profile] of value.profiles.entries()) {
            if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
                errors.push(`profiles[${index}] must be an object`);
                continue;
            }
            const normalized = typeof profile.name === 'string' ? profile.name.trim().toLocaleLowerCase() : '';
            for (const key of Object.keys(profile)) {
                if (!['name', 'values'].includes(key))
                    errors.push(`profiles[${index}].${key} is not supported`);
            }
            if (normalized.length < 1 || normalized.length > 40)
                errors.push(`profiles[${index}].name must be 1 to 40 characters`);
            else if (names.has(normalized))
                errors.push(`profile name is duplicated: ${profile.name}`);
            names.add(normalized);
            const profileValues = profile.values;
            if (!profileValues || typeof profileValues !== 'object' || Array.isArray(profileValues)) {
                errors.push(`profiles[${index}].values must be an object`);
                continue;
            }
            if (Object.hasOwn(profileValues, 'profiles-json'))
                errors.push('profiles cannot include profiles-json');
            errors.push(...validateStudioValues(profileValues).errors.map(error => `profiles[${index}]: ${error}`));
        }
        return {valid: errors.length === 0, errors, value: errors.length === 0 ? clone(value) : null};
    } catch (error) {
        return {valid: false, errors: [`invalid profile JSON: ${error.message}`], value: null};
    }
}

export function saveProfile(text, name, values) {
    const parsed = parseProfilesJson(text);
    if (!parsed.valid)
        throw new TypeError(parsed.errors.join('; '));
    const cleanName = typeof name === 'string' ? name.trim() : '';
    if (cleanName.length < 1 || cleanName.length > 40)
        throw new TypeError('Profile name must be 1 to 40 characters');
    const snapshot = Object.fromEntries(PROFILE_SETTING_KEYS.map(key => [key, values[key]]));
    const validation = validateStudioValues(snapshot);
    if (!validation.valid)
        throw new TypeError(validation.errors.join('; '));
    const profiles = parsed.value.profiles.filter(profile => profile.name.toLocaleLowerCase() !== cleanName.toLocaleLowerCase());
    if (profiles.length >= PROFILE_LIMIT)
        throw new RangeError(`No more than ${PROFILE_LIMIT} profiles can be saved`);
    profiles.push({name: cleanName, values: snapshot});
    return JSON.stringify({version: 1, profiles});
}

export function deleteProfile(text, name) {
    const parsed = parseProfilesJson(text);
    if (!parsed.valid)
        throw new TypeError(parsed.errors.join('; '));
    const profiles = parsed.value.profiles.filter(profile => profile.name !== name);
    return JSON.stringify({version: 1, profiles});
}

function writeValues(settings, values) {
    settings.delay();
    try {
        for (const [key, value] of Object.entries(values)) {
            let accepted;
            const type = STUDIO_SETTING_TYPES[key];
            if (type === 'boolean') accepted = settings.set_boolean(key, value);
            else if (type === 'int') accepted = settings.set_int(key, value);
            else if (type === 'strv') accepted = settings.set_strv(key, value);
            else accepted = settings.set_string(key, value);
            if (!accepted)
                throw new Error(`Could not save ${key}`);
        }
        settings.apply();
        const actual = readStudioValues(settings, Object.keys(values));
        if (!same(actual, values))
            throw new Error('Settings did not retain the requested configuration');
    } catch (error) {
        settings.revert();
        throw error;
    }
}

/** Apply one validated allowlisted settings snapshot with rollback on a partial write. */
export function applyStudioValues(settings, values) {
    const before = readStudioValues(settings);
    const next = {...before, ...clone(values)};
    const validation = validateStudioValues(next);
    if (!validation.valid)
        throw new TypeError(validation.errors.join('; '));
    writeValues(settings, Object.fromEntries(Object.entries(next)
        .filter(([key, value]) => !same(before[key], value))));
}

/** Atomic settings writer with rollback and in-session undo/redo history. */
export class ConfigurationHistory {
    constructor(settings, {onError = () => {}} = {}) {
        this._settings = settings;
        this._onError = onError;
        this._undo = [];
        this._redo = [];
        this._busy = false;
        this._current = readStudioValues(settings);
        this._changedId = settings.connect('changed', () => this._observeExternalChanges());
    }

    get canUndo() { return this._undo.length > 0; }
    get canRedo() { return this._redo.length > 0; }

    apply(changes) {
        const before = readStudioValues(this._settings);
        const next = {...before, ...clone(changes)};
        const validation = validateStudioValues(next);
        if (!validation.valid)
            throw new TypeError(validation.errors.join('; '));
        if (same(before, next))
            return;
        this._commit(before, next);
        this._remember(this._undo, before);
        this._redo.length = 0;
        this._current = clone(next);
    }

    reset(keys) {
        const defaults = {};
        for (const key of keys) {
            if (!Object.hasOwn(STUDIO_SETTING_TYPES, key))
                throw new TypeError(`Unsupported setting: ${key}`);
            defaults[key] = this._settings.get_default_value(key).deep_unpack();
        }
        this.apply(defaults);
    }

    resetAll() {
        this.reset(Object.keys(STUDIO_SETTING_TYPES));
    }

    undo() {
        if (!this.canUndo)
            return false;
        const current = readStudioValues(this._settings);
        const target = this._undo.pop();
        this._commit(current, target);
        this._remember(this._redo, current);
        this._current = clone(target);
        return true;
    }

    redo() {
        if (!this.canRedo)
            return false;
        const current = readStudioValues(this._settings);
        const target = this._redo.pop();
        this._commit(current, target);
        this._remember(this._undo, current);
        this._current = clone(target);
        return true;
    }

    _commit(before, next) {
        const changes = Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(before[key], value)));
        if (Object.keys(changes).length === 0)
            return;
        this._busy = true;
        try {
            writeValues(this._settings, changes);
        } catch (error) {
            try {
                const actual = readStudioValues(this._settings, Object.keys(changes));
                const restore = Object.fromEntries(Object.keys(changes)
                    .filter(key => !same(actual[key], before[key]))
                    .map(key => [key, before[key]]));
                if (Object.keys(restore).length > 0)
                    writeValues(this._settings, restore);
            } catch (rollbackError) {
                this._onError(new AggregateError([error, rollbackError], 'Configuration failed and rollback was incomplete'));
                throw new AggregateError([error, rollbackError], 'Configuration failed and rollback was incomplete');
            }
            throw error;
        } finally {
            this._busy = false;
        }
    }

    _observeExternalChanges() {
        if (this._busy)
            return;
        const next = readStudioValues(this._settings);
        if (same(this._current, next))
            return;
        const validation = validateStudioValues(next);
        if (!validation.valid) {
            this._busy = true;
            try {
                const changes = Object.fromEntries(Object.entries(this._current).filter(([key, value]) => !same(next[key], value)));
                writeValues(this._settings, changes);
            } catch (error) { this._onError(error); }
            finally { this._busy = false; }
            this._onError(new TypeError(`Rejected external Aura settings: ${validation.errors.join('; ')}`));
            return;
        }
        this._remember(this._undo, this._current);
        this._redo.length = 0;
        this._current = clone(next);
    }

    _remember(stack, snapshot) {
        stack.push(clone(snapshot));
        if (stack.length > HISTORY_LIMIT)
            stack.shift();
    }

    dispose() {
        if (this._changedId === null)
            return;
        this._settings.disconnect(this._changedId);
        this._changedId = null;
    }
}
