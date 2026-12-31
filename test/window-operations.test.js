import test from 'node:test';
import assert from 'node:assert/strict';
import {windowIsMaximized, setWindowMaximized} from '../src/core/window-operations.js';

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
