import test from 'node:test';
import assert from 'node:assert/strict';
import {Lifecycle} from '../src/core/lifecycle.js';

test('disposes resources once in reverse registration order', () => {
    const lifecycle = new Lifecycle();
    const order = [];
    lifecycle.add(() => order.push('first'));
    lifecycle.add(() => order.push('second'));
    lifecycle.dispose();
    lifecycle.dispose();
    assert.deepEqual(order, ['second', 'first']);
});

test('immediately disposes resources added after teardown', () => {
    const lifecycle = new Lifecycle();
    let disposed = false;
    lifecycle.dispose();
    lifecycle.add(() => { disposed = true; });
    assert.equal(disposed, true);
});

test('disconnects registered signals on teardown', () => {
    const lifecycle = new Lifecycle();
    const disconnected = [];
    const object = {connect: () => 7, disconnect: id => disconnected.push(id)};
    lifecycle.connect(object, 'notify::value', () => {});
    lifecycle.dispose();
    assert.deepEqual(disconnected, [7]);
});

test('continues cleanup after one resource throws', () => {
    const lifecycle = new Lifecycle();
    const cleaned = [];
    lifecycle.add(() => cleaned.push('last'));
    lifecycle.add(() => { throw new Error('cleanup fault'); });
    lifecycle.add(() => cleaned.push('first'));
    assert.throws(() => lifecycle.dispose(), AggregateError);
    assert.deepEqual(cleaned, ['first', 'last']);
});

test('removes timers, chrome actors, and keybindings through one cleanup scope', () => {
    const lifecycle = new Lifecycle();
    const removed = [];
    const source = {
        set_timeout: () => 11,
        clear_timeout: id => removed.push(`timer:${id}`),
    };
    const layout = {
        addChrome: actor => removed.push(`add:${actor}`),
        removeChrome: actor => removed.push(`chrome:${actor}`),
    };
    const wm = {
        addKeybinding: name => removed.push(`bind:${name}`),
        removeKeybinding: name => removed.push(`key:${name}`),
    };
    lifecycle.timeout(100, () => {}, source);
    lifecycle.addChrome(layout, 'dock');
    lifecycle.addKeybinding(wm, 'toggle-dock', {}, 0, 1, () => {});
    lifecycle.dispose();
    assert.deepEqual(removed, [
        'add:dock', 'bind:toggle-dock', 'key:toggle-dock', 'chrome:dock', 'timer:11',
    ]);
});

test('contains callback failures and reports their resource context', () => {
    const reports = [];
    const lifecycle = new Lifecycle({onError: (error, context) => reports.push({error, context})});
    let callback;
    lifecycle.connect({connect: (_signal, handler) => { callback = handler; return 1; }, disconnect() {}},
        'changed', () => { throw new Error('broken handler'); });
    assert.doesNotThrow(() => callback());
    assert.equal(reports[0].error.message, 'broken handler');
    assert.deepEqual(reports[0].context, {resource: 'signal', signal: 'changed'});
});

test('timer cancellation removes its source once and forgets the callback', () => {
    const lifecycle = new Lifecycle();
    const cleared = [];
    let handler;
    const source = {
        set_timeout: callback => { handler = callback; return 23; },
        clear_timeout: id => cleared.push(id),
    };
    let fired = false;
    const cancel = lifecycle.timeout(50, () => { fired = true; }, source);
    cancel();
    cancel();
    lifecycle.dispose();
    handler();
    assert.deepEqual(cleared, [23]);
    assert.equal(fired, false);
});

test('a fired timer releases its cleanup handle', () => {
    const lifecycle = new Lifecycle();
    const cleared = [];
    let handler;
    const source = {
        set_timeout: callback => { handler = callback; return 24; },
        clear_timeout: id => cleared.push(id),
    };
    let fired = false;
    lifecycle.timeout(50, () => { fired = true; }, source);
    handler();
    lifecycle.dispose();
    assert.equal(fired, true);
    assert.deepEqual(cleared, []);
});
