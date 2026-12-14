import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {STUDIO_SETTING_TYPES, validateStudioValues} from '../src/core/studio.js';

const xml = readFileSync(new URL('../schemas/org.gnome.shell.extensions.aura-desktop.gschema.xml', import.meta.url), 'utf8');
const decode = value => value.replaceAll('&lt;', '<').replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&apos;', "'");
const types = {b: 'boolean', i: 'int', s: 'string', as: 'strv'};
const schema = new Map([...xml.matchAll(/<key name="([^"]+)" type="([^"]+)"><default>([\s\S]*?)<\/default>/g)]
    .map(([, key, type, raw]) => [key, {type, raw: decode(raw)}]));

test('Studio settings exactly match schema names and value types', () => {
    assert.equal(schema.size, 113);
    for (const [key, type] of Object.entries(STUDIO_SETTING_TYPES))
        assert.equal(types[schema.get(key)?.type], type, `schema type for ${key}`);
    assert.deepEqual([...schema.keys()].filter(key => !STUDIO_SETTING_TYPES[key]).sort(),
        ['command-focus-deadline', 'safe-last-good']);
});

test('declared schema defaults satisfy the complete Studio configuration validator', () => {
    const values = {};
    for (const [key, type] of Object.entries(STUDIO_SETTING_TYPES)) {
        const raw = schema.get(key).raw;
        values[key] = type === 'boolean' ? raw === 'true' : type === 'int' ? Number(raw) :
            type === 'strv' ? [...raw.matchAll(/'([^']*)'/g)].map(match => match[1]) : raw.slice(1, -1);
    }
    const result = validateStudioValues(values);
    assert.equal(result.valid, true, result.errors.join('; '));
});
