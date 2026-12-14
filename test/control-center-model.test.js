import test from 'node:test';
import assert from 'node:assert/strict';
import {CONTROL_CENTER_CONTROLS, validateControlCenterLayouts, saveControlCenterLayout} from '../src/core/control-center-model.js';

test('control center accepts an empty layout document and bounded saved layout', () => {
    assert.deepEqual(validateControlCenterLayouts('').value, {version: 1, layouts: []});
    const text = saveControlCenterLayout('', 'Travel', ['network', 'brightness', 'airplane'], 'compact',
        {position: 'left', controlSize: 'large', width: 480, opacity: 82, cornerRadius: 30, animations: false});
    const parsed = validateControlCenterLayouts(text);
    assert.equal(parsed.valid, true, parsed.errors.join('; '));
    assert.deepEqual(parsed.value.layouts[0], {name: 'Travel', controls: ['network', 'brightness', 'airplane'], style: 'compact',
        appearance: {position: 'left', controlSize: 'large', width: 480, opacity: 82, cornerRadius: 30, animations: false}});
});

test('control center replaces matching layout names without duplicate entries', () => {
    let text = saveControlCenterLayout('', 'Work', ['volume', 'performance'], 'expanded');
    text = saveControlCenterLayout(text, 'work', ['network'], 'compact');
    const parsed = validateControlCenterLayouts(text);
    assert.equal(parsed.value.layouts.length, 1);
    assert.deepEqual(parsed.value.layouts[0].controls, ['network']);
});

test('control center rejects unsafe, duplicate, and unsupported layout data', () => {
    assert.equal(validateControlCenterLayouts('{"version":1,"layouts":[{"name":"X","controls":["wifi"],"style":"compact"}]}').valid, false);
    assert.equal(validateControlCenterLayouts('{"version":1,"layouts":[{"name":"X","controls":["network","network"],"style":"compact"}]}').valid, false);
    assert.equal(validateControlCenterLayouts('{"version":1,"layouts":[],"code":"x"}').valid, false);
    assert.equal(validateControlCenterLayouts('{"version":1,"layouts":"not-an-array"}').valid, false);
    assert.equal(validateControlCenterLayouts('{"version":1,"layouts":[{"name":"X","controls":["network"],"style":"compact","appearance":{"width":900}}]}').valid, false);
    assert.throws(() => saveControlCenterLayout('', '', CONTROL_CENTER_CONTROLS, 'compact'), /invalid name/);
});
