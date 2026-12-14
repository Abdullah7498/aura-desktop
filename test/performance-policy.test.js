import test from 'node:test';
import assert from 'node:assert/strict';
import {dockSnapshot} from '../src/core/dock-model.js';
import {widgetTickInterval} from '../src/core/widgets-model.js';
import {readSettings} from '../src/core/settings.js';
import {readFileSync} from 'node:fs';

test('Dock keeps a stable snapshot across app enumeration changes', () => {
    const first = dockSnapshot(['favorite.desktop'], ['b.desktop', 'a.desktop']);
    const second = dockSnapshot(['favorite.desktop'], ['a.desktop', 'b.desktop']);
    assert.deepEqual(first.ordered, ['favorite.desktop', 'a.desktop', 'b.desktop']);
    assert.equal(first.signature, second.signature);
    assert.notEqual(first.signature, dockSnapshot(['favorite.desktop'], ['a.desktop']).signature);
    assert.notEqual(first.layoutSignature, dockSnapshot(['favorite.desktop', 'a.desktop'], ['b.desktop']).layoutSignature);
    const runningFavorite = dockSnapshot(['favorite.desktop', 'a.desktop'], ['a.desktop', 'b.desktop']);
    assert.equal(runningFavorite.layoutSignature,
        dockSnapshot(['favorite.desktop', 'a.desktop'], ['b.desktop']).layoutSignature);
    assert.notEqual(first.signature, dockSnapshot(['a.desktop', 'favorite.desktop'], ['b.desktop']).signature);
});

test('Widget tick interval follows visible time needs', () => {
    assert.equal(widgetTickInterval(['calendar']), 60);
    assert.equal(widgetTickInterval(['clock', 'calendar']), 30);
    assert.equal(widgetTickInterval(['focus', 'clock']), 15);
});

test('configuration reader accesses only declared GSettings keys', () => {
    const schema = readFileSync(new URL('../schemas/org.gnome.shell.extensions.aura-desktop.gschema.xml', import.meta.url), 'utf8');
    const keys = new Set([...schema.matchAll(/<key name="([^"]+)"/g)].map(match => match[1]));
    const accessed = [];
    const settings = Object.fromEntries(['get_int', 'get_string', 'get_boolean', 'get_strv'].map(method =>
        [method, key => { accessed.push(key); return method === 'get_strv' ? [] : method === 'get_boolean' ? false : 0; }]));
    readSettings(settings);
    assert.deepEqual([...new Set(accessed.filter(key => !keys.has(key)))], []);
    assert.equal(accessed.length, new Set(accessed).size);
});
