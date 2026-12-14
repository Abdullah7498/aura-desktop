import test from 'node:test';
import assert from 'node:assert/strict';
import {extractAccentFromPixels} from '../src/core/adaptive-color.js';

test('wallpaper sample extraction produces a stable six-digit accent', () => {
    const pixels = new Uint8Array([
        190, 70, 44, 30, 145, 190,
        0, 0, 0, 255, 255, 255,
    ]);
    const accent = extractAccentFromPixels(pixels, 4, 1, 12, 3);
    assert.match(accent, /^#[0-9a-f]{6}$/);
    assert.equal(extractAccentFromPixels(new Uint8Array([0, 0, 0, 255, 255, 255]), 2, 1, 6, 3), null);
    assert.equal(extractAccentFromPixels(null, 0, 0, 0, 0), null);
});

test('wallpaper extraction ignores transparent pixels', () => {
    const pixels = new Uint8Array([255, 0, 0, 0, 40, 120, 190, 255]);
    assert.equal(extractAccentFromPixels(pixels, 2, 1, 8, 4), '#2878be');
});
