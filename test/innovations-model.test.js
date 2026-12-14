import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CANVAS, validateCanvas, validateContext, validateEdge, validateFlow, makeSnapshot, validateSnapshot} from '../src/core/innovations-model.js';

const valid = (fn, value) => { const result = fn(value); assert.equal(result.valid, true, result.errors.join('; ')); return result.value; };
const invalid = (fn, value) => assert.equal(fn(value).valid, false);

test('Canvas limits layout documents to supported unique component ids', () => {
    assert.deepEqual(valid(validateCanvas, '').components, DEFAULT_CANVAS.components);
    valid(validateCanvas, JSON.stringify({version: 1, components: ['dock', 'widgets']}));
    invalid(validateCanvas, '{"version":1,"components":["dock","dock"]}');
    invalid(validateCanvas, '{"version":1,"components":["script"]}');
    invalid(validateCanvas, '{"version":1,"components":["dock"],"code":"run"}');
});

test('Context rules require app, workspace, profile and reject duplicate matches', () => {
    valid(validateContext, JSON.stringify({version: 1, rules: [{appId: 'org.gnome.Terminal.desktop', workspace: 2, profile: 'Developer'}]}));
    valid(validateContext, JSON.stringify({version: 1, rules: [{workspace: 1, profile: 'Work'}]}));
    invalid(validateContext, JSON.stringify({version: 1, rules: [{appId: 'bad', workspace: 2, profile: 'Work'}]}));
    invalid(validateContext, JSON.stringify({version: 1, rules: [
        {appId: 'org.gnome.Terminal.desktop', workspace: 2, profile: 'Work'},
        {appId: 'org.gnome.Terminal.desktop', workspace: 2, profile: 'Developer'},
    ]}));
});

test('Edge accepts only labeled application IDs and known edges', () => {
    valid(validateEdge, JSON.stringify({version: 1, edge: 'right', shortcuts: [{appId: 'org.gnome.Terminal.desktop', label: 'Terminal'}]}));
    invalid(validateEdge, JSON.stringify({version: 1, edge: 'top', shortcuts: []}));
    invalid(validateEdge, JSON.stringify({version: 1, edge: 'left', shortcuts: [{appId: 'x.desktop', label: 'x', command: 'sh'}]}));
});

test('Flow is a bounded allowlisted declarative action format', () => {
    valid(validateFlow, JSON.stringify({version: 1, rules: [{when: 'window-focused', appId: 'org.gnome.Terminal.desktop', action: 'apply-profile', value: 'Developer'}]}));
    valid(validateFlow, JSON.stringify({version: 1, rules: [{when: 'focus-ended', action: 'set-theme', value: 'zen'}]}));
    invalid(validateFlow, JSON.stringify({version: 1, rules: [{when: 'window-focused', action: 'shell', value: 'rm -rf /'}]}));
    invalid(validateFlow, JSON.stringify({version: 1, rules: [{when: 'window-focused', action: 'start-focus', value: 0}]}));
});

test('Aura Safe snapshots are bounded versioned plain data', () => {
    const snap = makeSnapshot({'theme-preset': 'signature', 'snap-enabled': true}, 1234);
    assert.equal(valid(validateSnapshot, snap).timestamp, 1234);
    invalid(validateSnapshot, '{"version":1,"timestamp":1,"values":{},"script":"x"}');
    assert.throws(() => makeSnapshot('x'.repeat(70000)));
});
