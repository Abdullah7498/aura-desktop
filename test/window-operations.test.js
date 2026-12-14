import test from 'node:test';
import assert from 'node:assert/strict';
import {windowIsMaximized, setWindowMaximized} from '../src/core/window-operations.js';
import {readFileSync} from 'node:fs';

test('GNOME Shell main module is imported as a namespace', () => {
    for (const path of ['src/compat/shell51.js', 'src/modules/task09.js']) {
        const source = readFileSync(new URL('../' + path, import.meta.url), 'utf8');
        assert.ok(source.includes("import * as Main from 'resource:///org/gnome/shell/ui/main.js';"));
        assert.ok(!source.includes("import Main from 'resource:///org/gnome/shell/ui/main.js';"));
    }
});

test('Mutter 51 maximize operations use the current no-argument methods', () => {
    const calls = [];
    const window = {
        is_maximized(...args) { calls.push(['is_maximized', args]); return true; },
        maximize(...args) { calls.push(['maximize', args]); },
        unmaximize(...args) { calls.push(['unmaximize', args]); },
    };
    assert.equal(windowIsMaximized(null), false);
    assert.equal(windowIsMaximized(window), true);
    setWindowMaximized(window, true);
    setWindowMaximized(window, false);
    assert.deepEqual(calls, [['is_maximized', []], ['maximize', []], ['unmaximize', []]]);
});
