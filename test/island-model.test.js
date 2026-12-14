import test from 'node:test';
import assert from 'node:assert/strict';
import {IslandActivityModel} from '../src/core/island-model.js';

test('Island orders activities by configured priority with stable insertion order', () => {
    const model = new IslandActivityModel();
    model.upsert({id: 'first', title: 'First', priority: 40});
    model.upsert({id: 'second', title: 'Second', priority: 80});
    model.upsert({id: 'third', title: 'Third', priority: 40});
    assert.deepEqual(model.activities.map(item => item.id), ['second', 'first', 'third']);
    model.upsert({id: 'first', title: 'Updated', priority: 90});
    assert.deepEqual(model.activities.map(item => item.id), ['first', 'second', 'third']);
});

test('Island bounds provider text, priority, and compact state', () => {
    const model = new IslandActivityModel();
    const item = model.upsert({id: 'activity', title: 'x'.repeat(140), detail: 'd'.repeat(240), priority: 1000});
    assert.equal(item.title.length, 100);
    assert.equal(item.detail.length, 180);
    assert.equal(item.priority, 100);
    assert.equal(item.compact, true);
});

test('Island rejects malformed activities and removes missing ids safely', () => {
    const model = new IslandActivityModel();
    assert.throws(() => model.upsert({id: 'no-title'}), /id and title/);
    assert.equal(model.remove('missing'), false);
    assert.equal(model.size, 0);
});
