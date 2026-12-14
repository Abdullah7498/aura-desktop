import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_WIDGET_LAYOUT, saveWidgetPosition, validateWidgetLayout} from '../src/core/widgets-model.js';
import {DEFAULT_SPACES_DOCUMENT, findSpacesProfile, saveSpacesProfile, validateSpacesDocument} from '../src/core/spaces-model.js';

test('widget layouts default safely and persist bounded normalized drag and resize values', () => {
    const initial = validateWidgetLayout('');
    assert.equal(initial.valid, true);
    assert.equal(initial.value.clock.width, DEFAULT_WIDGET_LAYOUT.clock.width);
    const saved = saveWidgetPosition('', 'clock', {x: 0.5, y: 0.25, width: 420, height: 120});
    assert.deepEqual(validateWidgetLayout(saved).value.widgets.clock, {x: 0.5, y: 0.25, width: 420, height: 120});
});

test('widget layout rejects unsupported ids, out-of-bounds positions, and oversized cards', () => {
    for (const widget of [
        {clock: {x: 1.1, y: 0, width: 200, height: 100}},
        {unknown: {x: 0, y: 0, width: 200, height: 100}},
        {notes: {x: 0, y: 0, width: 900, height: 100}},
    ]) assert.equal(validateWidgetLayout(JSON.stringify({version: 1, widgets: widget})).valid, false);
});

test('Spaces provides Work, Personal, and Developer profiles with validated rules and groups', () => {
    const parsed = validateSpacesDocument(DEFAULT_SPACES_DOCUMENT);
    assert.equal(parsed.valid, true, parsed.errors.join('; '));
    assert.deepEqual(parsed.value.profiles.map(profile => profile.name), ['Work', 'Personal', 'Developer']);
    assert.equal(findSpacesProfile(DEFAULT_SPACES_DOCUMENT, 'developer').name, 'Developer');
});

test('Spaces profile import rejects invalid app IDs, duplicate rules, and out-of-range workspaces', () => {
    const bad = {version: 1, profiles: [{name: 'Bad', workspaces: ['One'], groups: [], rules: [
        {appId: 'sh -c evil', workspace: 1}, {appId: 'org.test.App.desktop', workspace: 2},
        {appId: 'org.test.App.desktop', workspace: 1},
    ]}]};
    assert.equal(validateSpacesDocument(JSON.stringify(bad)).valid, false);
});

test('Spaces profile saving replaces names case-insensitively and preserves schema validation', () => {
    const document = saveSpacesProfile(DEFAULT_SPACES_DOCUMENT,
        {name: 'Work', workspaces: ['One'], groups: [], rules: []});
    const parsed = validateSpacesDocument(document);
    assert.equal(parsed.valid, true);
    assert.equal(parsed.value.profiles.length, 3);
    assert.deepEqual(parsed.value.profiles[0].workspaces, ['One']);
});
