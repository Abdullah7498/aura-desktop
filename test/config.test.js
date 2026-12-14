import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULTS, colorToRgba, validateConfig} from '../src/core/config.js';

test('defaults satisfy the configuration contract', () => {
    assert.deepEqual(validateConfig({}), {valid: true, errors: [], value: DEFAULTS});
});

test('accepts boundary dock sizes', () => {
    for (const dockIconSize of [36, 88]) {
        assert.equal(validateConfig({dockIconSize}).valid, true);
    }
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
