import {THEME_PRESETS} from './theme-presets.js';
import {colorToRgba} from './config.js';

const ROOT_KEYS = new Set(['version', 'preset', 'appearance', 'adaptiveAccent', 'tokens', 'components']);
const COMPONENTS = ['dock', 'panel', 'popover', 'island', 'controlCenter', 'widget'];
const TOKEN_KEYS = new Set([
    'accentLight', 'accentDark', 'backgroundLight', 'backgroundDark',
    'foregroundLight', 'foregroundDark',
    'borderColorLight', 'borderColorDark', 'opacity', 'cornerRadius', 'borderWidth',
    'shadow', 'fontFamily', 'fontSize', 'fontWeight', 'spacing', 'gap', 'iconSize',
    'animationDuration',
]);
const COMPONENT_TOKEN_KEYS = new Set([
    'accentColor', 'backgroundColor', 'foregroundColor', 'borderColor',
    'opacity', 'cornerRadius', 'borderWidth', 'shadow', 'fontFamily', 'fontSize',
    'fontWeight', 'spacing', 'gap', 'iconSize', 'animationDuration',
]);
const COLOR_KEYS = new Set([
    'accentLight', 'accentDark', 'backgroundLight', 'backgroundDark',
    'foregroundLight', 'foregroundDark',
    'borderColorLight', 'borderColorDark', 'accentColor', 'backgroundColor',
    'foregroundColor', 'borderColor',
]);
const HEX = /^#[0-9a-fA-F]{6}$/;
const SHADOWS = new Set(['none', 'subtle', 'medium']);
const hasOwn = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const cloneJson = value => JSON.parse(JSON.stringify(value));

export function contrastRatio(foreground, background) {
    const luminance = hex => {
        const channels = [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
            .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
        return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    };
    const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
    return (values[0] + 0.05) / (values[1] + 0.05);
}

function compositeOpaque(hex, alpha, underlay) {
    const channels = [1, 3, 5].map(offset => {
        const foreground = Number.parseInt(hex.slice(offset, offset + 2), 16);
        const background = underlay;
        return Math.round(foreground * alpha + background * (1 - alpha)).toString(16).padStart(2, '0');
    });
    return `#${channels.join('')}`;
}

function validateTokenObject(value, label, errors, component = false) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        errors.push(`${label} must be an object`);
        return;
    }
    const allowed = component ? COMPONENT_TOKEN_KEYS : TOKEN_KEYS;
    for (const key of Object.keys(value)) {
        if (!allowed.has(key)) {
            errors.push(`${label}.${key} is not supported`);
            continue;
        }
        const item = value[key];
        if (COLOR_KEYS.has(key)) {
            if (typeof item !== 'string' || !HEX.test(item))
                errors.push(`${label}.${key} must be a six-digit hexadecimal color`);
        } else if (key === 'opacity') {
            if (typeof item !== 'number' || !Number.isFinite(item) || item < 0.5 || item > 1)
                errors.push(`${label}.${key} must be between 0.5 and 1`);
        } else if (key === 'cornerRadius') {
            if (!Number.isInteger(item) || item < 0 || item > 40)
                errors.push(`${label}.${key} must be an integer from 0 to 40`);
        } else if (key === 'borderWidth') {
            if (!Number.isInteger(item) || item < 0 || item > 3)
                errors.push(`${label}.${key} must be an integer from 0 to 3`);
        } else if (key === 'shadow') {
            if (!SHADOWS.has(item))
                errors.push(`${label}.${key} must be none, subtle, or medium`);
        } else if (key === 'fontFamily') {
            if (typeof item !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9 -]{0,39}$/.test(item))
                errors.push(`${label}.${key} contains unsupported characters`);
        } else if (key === 'fontSize') {
            if (!Number.isInteger(item) || item < 10 || item > 32)
                errors.push(`${label}.${key} must be an integer from 10 to 32`);
        } else if (key === 'fontWeight') {
            if (!Number.isInteger(item) || item < 300 || item > 800 || item % 100 !== 0)
                errors.push(`${label}.${key} must be a 100-step integer from 300 to 800`);
        } else if (['spacing', 'gap'].includes(key)) {
            if (!Number.isInteger(item) || item < 0 || item > 32)
                errors.push(`${label}.${key} must be an integer from 0 to 32`);
        } else if (key === 'iconSize') {
            if (!Number.isInteger(item) || item < 12 || item > 96)
                errors.push(`${label}.${key} must be an integer from 12 to 96`);
        } else if (key === 'animationDuration') {
            if (!Number.isInteger(item) || item < 0 || item > 500)
                errors.push(`${label}.${key} must be an integer from 0 to 500`);
        }
    }
}

export function validateThemeDocument(document) {
    const errors = [];
    if (!document || typeof document !== 'object' || Array.isArray(document))
        return {valid: false, errors: ['theme document must be a JSON object'], value: null};
    for (const key of Object.keys(document)) {
        if (!ROOT_KEYS.has(key)) errors.push(`theme.${key} is not supported`);
    }
    if (document.version !== 1)
        errors.push('theme.version must be 1');
    if (typeof document.preset !== 'string' || !hasOwn(THEME_PRESETS, document.preset))
        errors.push('theme.preset must name one of the seven built-in presets');
    if (!['system', 'light', 'dark'].includes(document.appearance))
        errors.push('theme.appearance must be system, light, or dark');
    if (typeof document.adaptiveAccent !== 'boolean')
        errors.push('theme.adaptiveAccent must be a boolean');
    if (!document.tokens || typeof document.tokens !== 'object' || Array.isArray(document.tokens))
        errors.push('theme.tokens must be an object');
    else
        validateTokenObject(document.tokens, 'theme.tokens', errors);
    if (!document.components || typeof document.components !== 'object' || Array.isArray(document.components)) {
        errors.push('theme.components must be an object');
    } else {
        for (const [name, value] of Object.entries(document.components)) {
            if (!COMPONENTS.includes(name)) {
                errors.push(`theme.components.${name} is not supported`);
                continue;
            }
            validateTokenObject(value, `theme.components.${name}`, errors, true);
        }
    }

    if (errors.length === 0) {
        const base = THEME_PRESETS[document.preset].tokens;
        const tokens = {...base, ...document.tokens};
        for (const mode of ['Light', 'Dark']) {
            const ratio = contrastRatio(tokens[`foreground${mode}`], tokens[`background${mode}`]);
            if (ratio < 4.5)
                errors.push(`theme.tokens foreground${mode} contrast is below 4.5:1`);
            for (const underlay of [0, 255]) {
                const blended = compositeOpaque(tokens[`background${mode}`], tokens.opacity, underlay);
                if (contrastRatio(tokens[`foreground${mode}`], blended) < 4.5)
                    errors.push(`theme.tokens foreground${mode} contrast on translucent surface is below 4.5:1`);
            }
        }
        for (const [name, component] of Object.entries(document.components ?? {})) {
            if (!COMPONENTS.includes(name) || !component || typeof component !== 'object')
                continue;
            for (const mode of ['Light', 'Dark']) {
                const foreground = component.foregroundColor ?? tokens[`foreground${mode}`];
                const background = component.backgroundColor ?? tokens[`background${mode}`];
                const opacity = component.opacity ?? tokens.opacity;
                for (const underlay of [0, 255]) {
                    const blended = compositeOpaque(background, opacity, underlay);
                    if (contrastRatio(foreground, blended) < 4.5)
                        errors.push(`theme.components.${name} translucent contrast is below 4.5:1 in ${mode.toLowerCase()} appearance`);
                }
            }
        }
    }
    return {valid: errors.length === 0, errors, value: errors.length === 0 ? cloneJson(document) : null};
}

export function parseThemeJson(text) {
    try {
        if (typeof text !== 'string' || text.length > 65536)
            return {valid: false, errors: ['theme JSON must be a string no larger than 64 KiB'], value: null};
        return validateThemeDocument(JSON.parse(text));
    } catch (error) {
        return {valid: false, errors: [`invalid JSON: ${error.message}`], value: null};
    }
}

export function resolveTheme(document, {systemScheme = 'light', reducedMotion = false, adaptiveAccent = null} = {}) {
    const validation = validateThemeDocument(document);
    if (!validation.valid)
        throw new TypeError(`Invalid Aura theme: ${validation.errors.join('; ')}`);
    const preset = THEME_PRESETS[document.preset];
    const tokens = {...preset.tokens, ...document.tokens};
    const mode = document.appearance === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : document.appearance;
    const suffix = mode === 'dark' ? 'Dark' : 'Light';
    if (adaptiveAccent && !HEX.test(adaptiveAccent))
        throw new TypeError('Adaptive accent must be a six-digit hexadecimal color');
    if (adaptiveAccent && document.adaptiveAccent)
        tokens[`accent${suffix}`] = adaptiveAccent;

    const base = {
        accentColor: tokens[`accent${suffix}`],
        backgroundColor: tokens[`background${suffix}`],
        foregroundColor: tokens[`foreground${suffix}`],
        surfaceColor: tokens[`background${suffix}`],
        borderColor: tokens[`borderColor${suffix}`],
        opacity: tokens.opacity,
        cornerRadius: tokens.cornerRadius,
        borderWidth: tokens.borderWidth,
        shadow: tokens.shadow,
        fontFamily: tokens.fontFamily,
        fontSize: tokens.fontSize,
        fontWeight: tokens.fontWeight,
        spacing: tokens.spacing,
        gap: tokens.gap,
        iconSize: tokens.iconSize,
        animationDuration: reducedMotion ? 0 : tokens.animationDuration,
    };
    const components = {};
    for (const name of COMPONENTS) {
        // The preset's component defaults apply first; imported component values win.
        const componentOverrides = {...preset.components[name], ...document.components[name]};
        const value = {...base, ...componentOverrides};
        if (componentOverrides.accentColor) value.accentColor = componentOverrides.accentColor;
        if (componentOverrides.backgroundColor) value.backgroundColor = componentOverrides.backgroundColor;
        if (componentOverrides.foregroundColor) value.foregroundColor = componentOverrides.foregroundColor;
        if (componentOverrides.borderColor) value.borderColor = componentOverrides.borderColor;
        value.surfaceColor = componentOverrides.backgroundColor ?? base.backgroundColor;
        value.surface = colorToRgba(value.surfaceColor, value.opacity);
        value.border = value.borderWidth > 0 ? `${value.borderWidth}px solid ${value.borderColor}` : 'none';
        value.shadowCss = value.shadow === 'subtle' ? '0 4px 18px rgba(0, 0, 0, 0.14)' :
            value.shadow === 'medium' ? '0 8px 26px rgba(0, 0, 0, 0.2)' : 'none';
        if (reducedMotion)
            value.animationDuration = 0;
        components[name] = value;
    }
    return {preset: document.preset, appearance: mode, adaptiveAccent: document.adaptiveAccent,
        reducedMotion, tokens, components};
}

export function exportThemeDocument(presetId, appearance, adaptiveAccent, overrides = '') {
    const base = cloneJson(THEME_PRESETS[presetId] ?? THEME_PRESETS.signature);
    if (overrides) {
        const parsed = parseThemeJson(overrides);
        if (parsed.valid) {
            base.tokens = {...base.tokens, ...parsed.value.tokens};
            base.components = {...base.components, ...parsed.value.components};
        }
    }
    return {...base, preset: presetId, appearance, adaptiveAccent};
}
