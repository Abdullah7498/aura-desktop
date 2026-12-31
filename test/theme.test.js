import test from 'node:test';
import assert from 'node:assert/strict';
import {contrastRatio, exportThemeDocument, parseThemeJson, resolveTheme} from '../src/core/theme-config.js';
import {THEME_PRESETS} from '../src/core/theme-presets.js';
import {ThemeEngine, createDesignTokens} from '../src/core/theme.js';

test('all seven built-in themes pass contrast and schema validation', () => {
    assert.equal(Object.keys(THEME_PRESETS).length, 7);
    for (const id of Object.keys(THEME_PRESETS)) {
        const document = exportThemeDocument(id, 'system', false);
        const parsed = parseThemeJson(JSON.stringify(document));
        assert.equal(parsed.valid, true, parsed.errors.join(', '));
        assert.ok(contrastRatio(document.tokens.foregroundLight, document.tokens.backgroundLight) >= 4.5);
        assert.ok(contrastRatio(document.tokens.foregroundDark, document.tokens.backgroundDark) >= 4.5);
    }
});

test('theme JSON rejects invalid contrast, unsafe font values, and unknown CSS-like keys', () => {
    const lowContrast = exportThemeDocument('signature', 'system', false);
    lowContrast.tokens.foregroundLight = '#FFFFFF';
    assert.match(parseThemeJson(JSON.stringify(lowContrast)).errors.join(' '), /contrast/);

    const unsafe = exportThemeDocument('signature', 'system', false);
    unsafe.tokens.fontFamily = 'Cantarell; background: url(file:///etc/passwd)';
    assert.match(parseThemeJson(JSON.stringify(unsafe)).errors.join(' '), /unsupported characters/);

    const unknown = exportThemeDocument('signature', 'system', false);
    unknown.tokens.css = 'background-image: url(...)';
    assert.match(parseThemeJson(JSON.stringify(unknown)).errors.join(' '), /not supported/);

    const component = exportThemeDocument('signature', 'system', false);
    component.components.dock.backgroundColor = '#FFFFFF';
    component.components.dock.foregroundColor = '#FFFFFF';
    assert.match(parseThemeJson(JSON.stringify(component)).errors.join(' '), /components.dock.*contrast/);
    assert.match(parseThemeJson(' '.repeat(65537)).errors.join(' '), /64 KiB/);
});

test('component overrides resolve independently and honor reduced motion', () => {
    const document = exportThemeDocument('frost', 'system', false);
    document.components.dock.cornerRadius = 30;
    document.components.dock.iconSize = 52;
    document.components.panel.cornerRadius = 0;
    document.tokens.animationDuration = 260;
    const light = resolveTheme(document, {systemScheme: 'light'});
    const dark = resolveTheme(document, {systemScheme: 'dark', reducedMotion: true});
    assert.equal(light.components.dock.cornerRadius, 30);
    assert.equal(light.components.panel.cornerRadius, 0);
    assert.equal(light.components.dock.iconSize, 52);
    assert.equal(light.components.dock.animationDuration, 260);
    assert.equal(dark.components.dock.animationDuration, 0);
    assert.equal(dark.appearance, 'dark');
});

test('adaptive accent affects only the active appearance and validates input', () => {
    const document = exportThemeDocument('signature', 'system', true);
    const theme = resolveTheme(document, {systemScheme: 'dark', adaptiveAccent: '#39A6C5'});
    assert.equal(theme.components.dock.accentColor, '#39A6C5');
    assert.throws(() => resolveTheme(document, {adaptiveAccent: 'red'}), /hexadecimal color/);
});

test('design tokens and engine restore pre-existing actor style', () => {
    const document = exportThemeDocument('signature', 'dark', false);
    const theme = resolveTheme(document);
    const tokens = createDesignTokens(theme, 'dock');
    assert.equal(tokens.accent, document.tokens.accentDark);
    assert.equal(tokens.radius, '22px');
    const engine = new ThemeEngine(theme);
    const actor = {
        style: 'color: white;',
        get_style() { return this.style; },
        set_style(style) { this.style = style; },
    };
    engine.styleDock(actor);
    assert.match(actor.style, /rgba\(23, 21, 29, 0.92\)/);
    engine.reset(actor);
    assert.equal(actor.style, 'color: white;');
    engine.stylePanel(actor);
    engine.clear();
    assert.equal(actor.style, 'color: white;');
    engine.styleDockTooltip(actor);
    assert.match(actor.style, /background-color: #F5F1FB/);
    engine.clear();
    assert.equal(engine.motionDuration('island', 160), 160);
    assert.equal(engine.motionDuration('island', 500), 500);
    assert.equal(new ThemeEngine(resolveTheme(document, {reducedMotion: true})).motionDuration('island', 500), 0);
});
