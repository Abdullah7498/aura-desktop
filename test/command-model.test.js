import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateExpression, validateCommandDocument} from '../src/core/command-model.js';

test('calculator evaluates arithmetic without dynamic code execution', () => {
    assert.equal(evaluateExpression('2 + 3 * 4'), 14);
    assert.equal(evaluateExpression('(2 + 3) * 4'), 20);
    assert.equal(evaluateExpression('2^3^2'), 512);
    assert.equal(evaluateExpression('-8 / 2'), -4);
    assert.equal(evaluateExpression('1e3 + .25'), 1000.25);
});

test('calculator rejects code, malformed input, non-finite values, and excessive size', () => {
    for (const input of ['globalThis.process.exit()', '2 3', '1 / 0', '2 ** 999', '1 +', '', '9'.repeat(129)])
        assert.throws(() => evaluateExpression(input));
});

test('command documents require explicit authorization and only allow app ids and folders', () => {
    const valid = validateCommandDocument(JSON.stringify({version: 1,
        commands: [{name: 'Editor', desktopId: 'org.example.Editor.desktop', authorized: true}],
        projects: [{name: 'Aura', path: '/home/test/aura'}]}));
    assert.equal(valid.valid, true);
    assert.equal(valid.value.commands[0].authorized, true);
    for (const value of [
        {commands: [{name: 'Run', desktopId: 'x.desktop', authorized: false}], projects: []},
        {commands: [{name: 'Shell', desktopId: 'bash -c evil', authorized: true}], projects: []},
        {commands: [], projects: [{name: 'Remote', path: 'https://example.test'}]},
        {commands: [{name: 'Same', desktopId: 'a.desktop', authorized: true}], projects: [{name: 'same', path: '/tmp'}]},
    ]) assert.equal(validateCommandDocument(JSON.stringify({version: 1, ...value})).valid, false);
});
