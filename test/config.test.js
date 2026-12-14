import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULTS, colorToRgba, validateConfig} from '../src/core/config.js';

test('defaults satisfy the configuration contract', () => {
    assert.deepEqual(validateConfig({}), {valid: true, errors: [], value: DEFAULTS});
});

test('Command defaults, shortcut, appearance, and declarative actions validate', () => {
    assert.equal(validateConfig({}).valid, true);
    assert.equal(validateConfig({commandShortcut: '<Super><Shift>space', commandWidth: 900,
        commandDocuments: JSON.stringify({version: 1, commands: [{name: 'Editor', desktopId: 'org.editor.desktop', authorized: true}], projects: []})}).valid, true);
    for (const override of [{commandWidth: 479}, {commandOpacity: 101}, {commandShortcut: ' '},
        {commandDocuments: '{"version":1,"commands":[{"name":"run","desktopId":"sh.desktop","authorized":false}],"projects":[]}'}])
        assert.equal(validateConfig(override).valid, false);
});

test('Widgets, Snap, and Spaces settings validate their bounds and shortcuts', () => {
    assert.equal(validateConfig({widgetsEnabled: true, widgetIds: ['clock', 'cpu'], widgetSampleInterval: 30,
        snapGap: 64, snapAutoTile: true, spacesActiveProfile: 'Developer'}).valid, true);
    for (const override of [{widgetIds: ['cpu', 'cpu']}, {widgetOpacity: 101}, {snapGap: 65},
        {snapShortcuts: ['bad shortcut']}, {spacesActiveProfile: 'Missing'}, {widgetNotes: 'n'.repeat(8193)}])
        assert.equal(validateConfig(override).valid, false);
});

test('accepts boundary dock sizes', () => {
    for (const dockIconSize of [36, 88]) {
        assert.equal(validateConfig({dockIconSize}).valid, true);
    }
});

test('accepts all supported dock and panel layout options', () => {
    const result = validateConfig({dockPosition: 'top', dockLayout: 'attached', dockMonitor: 2,
        dockIntelligentHide: true, dockMagnify: true, panelStyle: 'attached', panelHeight: 64,
        panelMargin: 0, panelComponentOrder: ['applications', 'workspaces']});
    assert.equal(result.valid, true, result.errors.join('; '));
});

test('validates Aura Island appearance, provider, timing, shortcut, and priority settings', () => {
    assert.equal(validateConfig({islandPosition: 'bottom-center', islandShape: 'rounded', islandWidth: 620,
        islandHeight: 120, islandOpacity: 50, islandDisplayDuration: 10000,
        islandBluetoothEnabled: false, islandPriorityMpris: 0,
        toggleIslandShortcut: '<Ctrl><Alt>i'}).valid, true);
    const invalid = validateConfig({islandPosition: 'center', islandWidth: 200, islandShape: 'oval',
        islandOpacity: 101, islandAnimationDuration: 800, islandPriorityTimer: -1,
        toggleIslandShortcut: 'invalid shortcut'});
    assert.equal(invalid.valid, false);
    assert.equal(invalid.errors.length, 7);
});

test('validates Control Center control ordering, layout, and saved layout document', () => {
    assert.equal(validateConfig({controlCenterPosition: 'left', controlCenterLayout: 'compact',
        controlCenterControlSize: 'large', controlCenterControls: ['network', 'brightness'],
        controlCenterSavedLayouts: '{"version":1,"layouts":[{"name":"Travel","controls":["network"],"style":"compact"}]}'}).valid, true);
    const invalid = validateConfig({controlCenterPosition: 'center', controlCenterLayout: 'small',
        controlCenterControlSize: 'huge', controlCenterWidth: 900,
        controlCenterControls: ['network', 'network'], controlCenterSavedLayouts: '{broken'});
    assert.equal(invalid.valid, false);
    assert.equal(invalid.errors.length, 6);
});

test('rejects invalid monitor, dimension, and component ordering values', () => {
    const result = validateConfig({dockMonitor: 8, dockLayout: 'glassy', panelHeight: 100,
        panelMargin: -1, panelComponentOrder: ['workspaces', 'workspaces']});
    assert.equal(result.valid, false);
    assert.equal(result.errors.length, 5);
});

test('reports every invalid configurable value', () => {
    const result = validateConfig({dockPosition: 'center', dockIconSize: 20,
        dockAutohide: 'yes', toggleDockShortcut: 'malformed shortcut'});
    assert.equal(result.valid, false);
    assert.equal(result.errors.length, 4);
});

test('accepts customizable dock accelerator strings', () => {
    assert.equal(validateConfig({toggleDockShortcut: '<Ctrl><Alt>space'}).valid, true);
    assert.equal(validateConfig({toggleDockShortcut: 'bad shortcut'}).valid, false);
});

test('converts only validated six-digit colors to rgba', () => {
    assert.equal(colorToRgba('#8b7cff', 0.5), 'rgba(139, 124, 255, 0.5)');
    assert.throws(() => colorToRgba('red'), TypeError);
    assert.throws(() => colorToRgba('#ffffff', 2), RangeError);
});
