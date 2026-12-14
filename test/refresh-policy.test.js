import test from 'node:test';
import assert from 'node:assert/strict';
import {refreshAction} from '../src/core/refresh-policy.js';

test('live owner settings validate without restarting unrelated modules', () => {
    for (const key of ['widget-notes', 'command-focus-deadline', 'control-center-focus-mode',
        'canvas-layout', 'edge-config', 'spaces-profiles'])
        assert.equal(refreshAction(key), 'validate');
    assert.equal(refreshAction('safe-last-good'), 'none');
    assert.equal(refreshAction('dock-position'), 'restart');
    assert.equal(refreshAction('theme-preset'), 'restart');
});
