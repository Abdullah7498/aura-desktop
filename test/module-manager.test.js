import test from 'node:test';
import assert from 'node:assert/strict';
import {Lifecycle} from '../src/core/lifecycle.js';
import {ModuleManager} from '../src/core/module-manager.js';

test('isolates a failed module and leaves healthy modules active', () => {
    const errors = [];
    const root = new Lifecycle();
    const manager = new ModuleManager(root, (error, context) => errors.push({error, context}));
    const stopped = [];
    manager.register('dock', scope => {
        scope.add(() => stopped.push('dock-cleaned'));
        throw new Error('dock failed');
    });
    manager.register('panel', scope => {
        scope.add(() => stopped.push('panel-cleaned'));
    });
    manager.startAll();
    assert.deepEqual(manager.activeModules, ['panel']);
    assert.equal(errors[0].error.message, 'dock failed');
    assert.deepEqual(errors[0].context, {module: 'dock', phase: 'enable'});
    assert.deepEqual(stopped, ['dock-cleaned']);
    root.dispose();
    assert.deepEqual(stopped, ['dock-cleaned', 'panel-cleaned']);
});

test('supports independent module disable and rejects duplicate registrations', () => {
    const root = new Lifecycle();
    const manager = new ModuleManager(root, () => {});
    let disposed = 0;
    manager.register('panel', scope => scope.add(() => disposed++));
    assert.throws(() => manager.register('panel', () => {}), /already registered/);
    manager.enable('panel');
    manager.disable('panel');
    assert.equal(disposed, 1);
    root.dispose();
    assert.equal(disposed, 1);
});
