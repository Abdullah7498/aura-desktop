import test from 'node:test';
import assert from 'node:assert/strict';
import {ConfigurationHistory, STUDIO_SETTING_TYPES, parseProfilesJson, readStudioValues,
    saveProfile, deleteProfile, validateStudioValues} from '../src/core/studio.js';
import {applyPerformanceSettings} from '../src/core/performance.js';

const DEFAULTS = {
    'dock-position': 1, 'dock-layout': 'floating', 'dock-monitor': -1, 'dock-icon-size': 56,
    'dock-autohide': true, 'dock-intelligent-hide': false, 'dock-magnify': false, 'dock-enabled': true,
    'toggle-dock': ['<Super><Shift>d'], 'theme-preset': 'signature', 'theme-appearance': 'system',
    'adaptive-accent': false, 'theme-json': '', 'panel-style': 'floating', 'panel-height': 36,
    'panel-margin': 8, 'panel-show-workspaces': true, 'panel-show-app-menu': true, 'panel-enabled': true,
    'panel-component-order': ['workspaces', 'applications'], 'performance-profile': 'balanced',
    'performance-animation-duration': -1, 'performance-shadow-mode': 'profile', 'profiles-json': '',
    'island-enabled': true, 'island-position': 0, 'island-width': 360, 'island-height': 48,
    'island-shape': 'capsule', 'island-corner-radius': 24, 'island-opacity': 94,
    'island-animation-duration': 160, 'island-display-duration': 3200,
    'island-mpris-enabled': true, 'island-volume-enabled': true, 'island-brightness-enabled': true,
    'island-battery-enabled': true, 'island-bluetooth-enabled': true, 'island-timer-enabled': true,
    'island-notifications-enabled': true, 'island-recording-enabled': true,
    'toggle-island': ['<Super><Shift>i'], 'island-priority-mpris': 90, 'island-priority-volume': 60,
    'island-priority-brightness': 55, 'island-priority-battery': 65, 'island-priority-bluetooth': 50,
    'island-priority-timer': 80, 'island-priority-notifications': 70, 'island-priority-recording': 85,
    'control-center-enabled': true, 'control-center-position': 'right', 'control-center-layout': 'expanded',
    'control-center-control-size': 'normal', 'control-center-width': 380, 'control-center-opacity': 94,
    'control-center-corner-radius': 20, 'control-center-animations': true,
    'control-center-controls': ['network', 'bluetooth', 'volume', 'brightness', 'battery', 'power-profile',
        'dark-mode', 'night-light', 'do-not-disturb', 'airplane', 'media', 'recording', 'focus', 'performance'],
    'control-center-saved-layouts': '', 'control-center-focus-mode': false,
    'control-center-focus-restore-banners': true,
    'command-enabled': true, 'toggle-command': ['<Super><Shift>space'], 'command-width': 720,
    'command-opacity': 96, 'command-corner-radius': 20, 'command-animations': true,
    'command-file-search': false, 'command-documents': '',
    'widgets-enabled': true, 'widget-ids': ['clock', 'calendar', 'battery', 'media', 'notes', 'focus'],
    'widget-layout': '', 'widget-opacity': 92, 'widget-corner-radius': 18, 'widget-sample-interval': 5,
    'widget-notes': '', 'widget-edit-shortcut': ['<Super><Shift>w'],
    'snap-enabled': true, 'snap-gap': 12, 'snap-auto-tile': false,
    'snap-left': ['<Super><Alt>Left'], 'snap-right': ['<Super><Alt>Right'],
    'snap-top': ['<Super><Alt>Up'], 'snap-bottom': ['<Super><Alt>Down'],
    'snap-top-left': ['<Super><Alt>u'], 'snap-top-right': ['<Super><Alt>i'],
    'snap-bottom-left': ['<Super><Alt>j'], 'snap-bottom-right': ['<Super><Alt>k'], 'snap-float': ['<Super><Alt>f'],
    'spaces-enabled': true,
    'spaces-profiles': '{"version":1,"profiles":[{"name":"Work","workspaces":["One"],"groups":[],"rules":[]}]}',
    'spaces-active-profile': 'Work',
    'canvas-enabled': false, 'canvas-layout': '', 'canvas-shortcut': ['<Super><Shift>c'],
    'context-enabled': false, 'context-auto-switch': false, 'context-rules': '',
    'focus-enabled': false, 'focus-duration': 25, 'focus-hide-widgets': false, 'focus-shortcut': ['<Super><Shift>f'],
    'edge-enabled': false, 'edge-shortcut': ['<Super><Shift>e'], 'edge-config': '', 'flow-enabled': false, 'flow-rules': '',
    'morph-enabled': false, 'morph-duration': 180, 'safe-enabled': true,
};

class MockSettings {
    constructor() {
        this.values = structuredClone(DEFAULTS);
        this.pending = null;
        this.listeners = new Map();
        this.nextId = 1;
        this.failKey = null;
        this.dropApplyKey = null;
    }

    connect(_signal, callback) {
        const id = this.nextId++;
        this.listeners.set(id, callback);
        return id;
    }
    disconnect(id) { this.listeners.delete(id); }
    delay() { this.pending = {}; }
    apply() {
        const changed = Object.keys(this.pending).filter(key => key !== this.dropApplyKey);
        for (const key of changed)
            this.values[key] = structuredClone(this.pending[key]);
        this.pending = null;
        for (const key of changed)
            for (const callback of this.listeners.values()) callback(this, key);
    }
    revert() { this.pending = null; }
    get_default_value(key) { return {deep_unpack: () => structuredClone(DEFAULTS[key])}; }
    _get(key) { return (this.pending && Object.hasOwn(this.pending, key) ? this.pending : this.values)[key]; }
    _set(key, value) {
        if (key === this.failKey) return false;
        if (this.pending) this.pending[key] = structuredClone(value);
        else this.values[key] = structuredClone(value);
        return true;
    }
    get_boolean(key) { return this._get(key); }
    get_int(key) { return this._get(key); }
    get_string(key) { return this._get(key); }
    get_strv(key) { return structuredClone(this._get(key)); }
    set_boolean(key, value) { return this._set(key, value); }
    set_int(key, value) { return this._set(key, value); }
    set_string(key, value) { return this._set(key, value); }
    set_strv(key, value) { return this._set(key, value); }
}

test('Studio snapshots validate and write a multi-setting change atomically', () => {
    const settings = new MockSettings();
    const history = new ConfigurationHistory(settings);
    history.apply({'dock-icon-size': 72, 'panel-height': 44});
    assert.equal(settings.get_int('dock-icon-size'), 72);
    assert.equal(settings.get_int('panel-height'), 44);
    assert.equal(history.canUndo, true);
    history.dispose();
});

test('Studio validates, profiles, undoes, and resets Aura Island settings', () => {
    const settings = new MockSettings();
    const history = new ConfigurationHistory(settings);
    history.apply({'island-position': 3, 'island-width': 480, 'island-bluetooth-enabled': false,
        'island-priority-mpris': 100});
    assert.equal(settings.get_int('island-position'), 3);
    assert.equal(settings.get_boolean('island-bluetooth-enabled'), false);
    assert.equal(history.undo(), true);
    assert.equal(settings.get_int('island-width'), 360);
    const document = saveProfile('', 'Island setup', readStudioValues(settings));
    const parsed = parseProfilesJson(document);
    assert.equal(parsed.valid, true, parsed.errors.join('; '));
    assert.equal(parsed.value.profiles[0].values['island-priority-mpris'], 90);
    history.reset(['island-enabled', 'island-width']);
    assert.equal(settings.get_boolean('island-enabled'), true);
    assert.equal(settings.get_int('island-width'), 360);
    history.dispose();
});

test('Studio stores Control Center layout changes in history and profiles', () => {
    const settings = new MockSettings();
    const history = new ConfigurationHistory(settings);
    history.apply({'control-center-position': 'left', 'control-center-layout': 'compact',
        'control-center-control-size': 'large', 'control-center-controls': ['network', 'volume']});
    assert.equal(settings.get_string('control-center-position'), 'left');
    assert.deepEqual(settings.get_strv('control-center-controls'), ['network', 'volume']);
    const profile = saveProfile('', 'Control Center', readStudioValues(settings));
    const parsed = parseProfilesJson(profile);
    assert.equal(parsed.valid, true, parsed.errors.join('; '));
    assert.equal(parsed.value.profiles[0].values['control-center-layout'], 'compact');
    assert.deepEqual(parsed.value.profiles[0].values['control-center-controls'], ['network', 'volume']);
    assert.equal(history.undo(), true);
    assert.equal(settings.get_string('control-center-position'), 'right');
    assert.deepEqual(settings.get_strv('control-center-controls'), DEFAULTS['control-center-controls']);
    history.dispose();
});

test('Studio validates, stores, undoes, and profiles Aura Command settings', () => {
    const settings = new MockSettings();
    const history = new ConfigurationHistory(settings);
    const documents = JSON.stringify({version: 1, commands: [{name: 'Editor', desktopId: 'org.editor.desktop', authorized: true}], projects: []});
    history.apply({'command-width': 840, 'command-file-search': true, 'command-documents': documents});
    assert.equal(settings.get_int('command-width'), 840);
    assert.equal(JSON.parse(settings.get_string('command-documents')).commands[0].authorized, true);
    assert.equal(history.undo(), true);
    assert.equal(settings.get_int('command-width'), 720);
    assert.equal(history.redo(), true);
    assert.equal(settings.get_boolean('command-file-search'), true);
});

test('Studio validates and restores Widgets, Snap, and Spaces settings as one snapshot', () => {
    const settings = new MockSettings();
    const history = new ConfigurationHistory(settings);
    const profiles = JSON.stringify({version: 1, profiles: [{name: 'Developer', workspaces: ['Editor', 'Terminal'],
        groups: [{name: 'Code', apps: ['org.gnome.TextEditor.desktop']}],
        rules: [{appId: 'org.gnome.TextEditor.desktop', workspace: 1}]}]});
    history.apply({'widget-ids': ['clock', 'cpu', 'memory'], 'widget-sample-interval': 10,
        'snap-gap': 20, 'snap-auto-tile': true, 'spaces-profiles': profiles, 'spaces-active-profile': 'Developer'});
    assert.deepEqual(settings.get_strv('widget-ids'), ['clock', 'cpu', 'memory']);
    assert.equal(settings.get_int('snap-gap'), 20);
    assert.equal(settings.get_string('spaces-active-profile'), 'Developer');
    assert.equal(history.undo(), true);
    assert.equal(settings.get_int('snap-gap'), 12);
    assert.equal(settings.get_string('spaces-active-profile'), 'Work');
    history.dispose();
});

test('Studio validates, profiles, and restores Aura innovation settings safely', () => {
    const settings = new MockSettings();
    const history = new ConfigurationHistory(settings);
    const rules = JSON.stringify({version: 1, rules: [{when: 'window-focused', action: 'apply-profile', value: 'Developer'}]});
    history.apply({'flow-rules': rules, 'flow-enabled': true, 'focus-duration': 45, 'canvas-layout': '{"version":1,"components":["dock","widgets"]}'});
    assert.equal(settings.get_string('flow-rules'), rules);
    assert.equal(history.undo(), true);
    assert.equal(settings.get_int('focus-duration'), 25);
    assert.equal(validateStudioValues({'flow-rules': '{"version":1,"rules":[{"when":"window-focused","action":"shell","value":"id"}]}'}).valid, false);
    assert.equal(validateStudioValues({'edge-config': '{"version":1,"edge":"left","shortcuts":[{"appId":"x.desktop","label":"x","command":"run"}]}'}).valid, false);
    assert.equal(validateStudioValues({'morph-duration': 501}).valid, false);
    assert.equal(validateStudioValues({'focus-shortcut': ['bad key']}).valid, false);
    const profile = parseProfilesJson(saveProfile('', 'Focus', readStudioValues(settings)));
    assert.equal(profile.valid, true, profile.errors.join('; '));
    assert.equal(profile.value.profiles[0].values['focus-duration'], 25);
    history.dispose();
});

test('Studio undo and redo restore full configuration snapshots', () => {
    const settings = new MockSettings();
    const history = new ConfigurationHistory(settings);
    history.apply({'dock-position': 0});
    history.apply({'dock-position': 3, 'dock-icon-size': 64});
    assert.equal(history.undo(), true);
    assert.equal(settings.get_int('dock-position'), 0);
    assert.equal(settings.get_int('dock-icon-size'), 56);
    assert.equal(history.redo(), true);
    assert.equal(settings.get_int('dock-position'), 3);
    assert.equal(settings.get_int('dock-icon-size'), 64);
    history.dispose();
});

test('invalid and failed configuration changes keep the preceding values', () => {
    const settings = new MockSettings();
    const history = new ConfigurationHistory(settings);
    assert.throws(() => history.apply({'dock-icon-size': 500}), /dockIconSize/);
    assert.equal(settings.get_int('dock-icon-size'), 56);
    settings.failKey = 'panel-height';
    assert.throws(() => history.apply({'dock-icon-size': 70, 'panel-height': 48}), /Could not save panel-height/);
    assert.equal(settings.get_int('dock-icon-size'), 56);
    assert.equal(settings.get_int('panel-height'), 36);
    history.dispose();
});

test('restores already-applied keys when a setting backend drops part of a write', () => {
    const settings = new MockSettings();
    const history = new ConfigurationHistory(settings);
    settings.dropApplyKey = 'panel-height';
    assert.throws(() => history.apply({'dock-icon-size': 72, 'panel-height': 48}), /did not retain/);
    assert.equal(settings.get_int('dock-icon-size'), 56);
    assert.equal(settings.get_int('panel-height'), 36);
    history.dispose();
});

test('valid external changes enter history and invalid changes restore the last valid snapshot', () => {
    const settings = new MockSettings();
    const history = new ConfigurationHistory(settings);
    const notify = (key, value) => {
        settings.values[key] = value;
        for (const callback of settings.listeners.values()) callback(settings, key);
    };
    notify('dock-icon-size', 72);
    assert.equal(history.canUndo, true);
    history.undo();
    assert.equal(settings.get_int('dock-icon-size'), 56);
    notify('dock-icon-size', 72);
    assert.equal(settings.get_int('dock-icon-size'), 72);
    notify('dock-icon-size', 500);
    assert.equal(settings.get_int('dock-icon-size'), 72);
    history.dispose();
});

test('individual and full resets use the schema defaults', () => {
    const settings = new MockSettings();
    const history = new ConfigurationHistory(settings);
    history.apply({'dock-position': 3, 'dock-icon-size': 80});
    history.reset(['dock-icon-size']);
    assert.equal(settings.get_int('dock-icon-size'), 56);
    assert.equal(settings.get_int('dock-position'), 3);
    history.resetAll();
    assert.deepEqual(readStudioValues(settings), DEFAULTS);
    assert.equal(Object.keys(STUDIO_SETTING_TYPES).length, Object.keys(DEFAULTS).length);
    history.dispose();
});

test('profiles validate, save, replace and delete supported snapshots', () => {
    const settings = new MockSettings();
    const snapshot = readStudioValues(settings);
    const saved = saveProfile('', 'Work', snapshot);
    assert.equal(parseProfilesJson(saved).valid, true);
    const replaced = saveProfile(saved, 'work', {...snapshot, 'dock-position': 2});
    assert.equal(parseProfilesJson(replaced).value.profiles.length, 1);
    assert.equal(parseProfilesJson(replaced).value.profiles[0].values['dock-position'], 2);
    assert.equal(parseProfilesJson(deleteProfile(replaced, 'work')).value.profiles.length, 0);
    assert.equal(parseProfilesJson('{"version":1,"profiles":[{"name":"x","values":{"eval":"bad"}}]}').valid, false);
});

test('performance profile values remain individually overridable and honor reduced motion', async () => {
    const {resolveTheme} = await import('../src/core/theme-config.js');
    const {THEME_PRESETS} = await import('../src/core/theme-presets.js');
    const base = resolveTheme(THEME_PRESETS.signature);
    const lite = applyPerformanceSettings(base, {'performance-profile': 'lite', performanceProfile: 'lite',
        performanceAnimationDuration: -1, performanceShadowMode: 'profile'});
    assert.equal(lite.components.dock.animationDuration, 70);
    assert.equal(lite.components.dock.shadow, 'none');
    const override = applyPerformanceSettings({...base, reducedMotion: true}, {performanceProfile: 'ultra',
        performanceAnimationDuration: 300, performanceShadowMode: 'on'});
    assert.equal(override.components.panel.animationDuration, 0);
    assert.equal(override.components.dock.shadow, 'subtle');
    const customDocument = structuredClone(THEME_PRESETS.signature);
    customDocument.tokens.animationDuration = 210;
    customDocument.components.dock.animationDuration = 320;
    const custom = applyPerformanceSettings(resolveTheme(customDocument), {performanceProfile: 'lite',
        performanceAnimationDuration: -1, performanceShadowMode: 'profile'});
    assert.equal(custom.components.panel.animationDuration, 210);
    assert.equal(custom.components.dock.animationDuration, 320);
    const reduced = applyPerformanceSettings(resolveTheme(customDocument, {reducedMotion: true}), {
        performanceProfile: 'ultra', performanceAnimationDuration: 300, performanceShadowMode: 'profile'});
    assert.equal(reduced.components.dock.animationDuration, 0);
    assert.equal(validateStudioValues({'performance-profile': 'unknown'}).valid, false);
});
