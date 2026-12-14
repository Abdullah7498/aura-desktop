export const CONTROL_CENTER_CONTROLS = Object.freeze([
    'network', 'bluetooth', 'volume', 'brightness', 'battery', 'power-profile',
    'dark-mode', 'night-light', 'do-not-disturb', 'airplane', 'media',
    'recording', 'focus', 'performance',
]);

export const DEFAULT_CONTROL_CENTER_ORDER = CONTROL_CENTER_CONTROLS;
const MAX_LAYOUTS = 8;
const clone = value => JSON.parse(JSON.stringify(value));

export function validateControlCenterLayouts(text) {
    const errors = [];
    if (typeof text !== 'string' || text.length > 32768)
        return {valid: false, errors: ['layouts must be JSON text no larger than 32 KiB'], value: null};
    if (!text) return {valid: true, errors: [], value: {version: 1, layouts: []}};
    let value;
    try { value = JSON.parse(text); } catch (error) {
        return {valid: false, errors: [`invalid layouts JSON: ${error.message}`], value: null};
    }
    if (!value || Array.isArray(value) || typeof value !== 'object' || value.version !== 1 ||
        Object.keys(value).some(key => !['version', 'layouts'].includes(key)) || !Array.isArray(value.layouts))
        errors.push('layout document must contain version 1 and a layouts array');
    else if (value.layouts.length > MAX_LAYOUTS)
        errors.push(`at most ${MAX_LAYOUTS} saved layouts are supported`);
    const names = new Set();
    const layouts = Array.isArray(value?.layouts) ? value.layouts : [];
    for (const [index, layout] of layouts.entries()) {
        if (!layout || Array.isArray(layout) || typeof layout !== 'object' ||
        Object.keys(layout).some(key => !['name', 'controls', 'style', 'appearance'].includes(key))) {
            errors.push(`layout ${index + 1} has unsupported fields`);
            continue;
        }
        if (typeof layout.name !== 'string' || !/^[\p{L}\p{N}][\p{L}\p{N} _-]{0,31}$/u.test(layout.name))
            errors.push(`layout ${index + 1} has an invalid name`);
        else if (names.has(layout.name.toLowerCase())) errors.push(`layout name ${layout.name} is duplicated`);
        else names.add(layout.name.toLowerCase());
        if (!Array.isArray(layout.controls) || layout.controls.some(item => !CONTROL_CENTER_CONTROLS.includes(item)) ||
            new Set(layout.controls).size !== layout.controls.length)
            errors.push(`layout ${index + 1} controls must be unique supported control ids`);
        if (!['compact', 'expanded'].includes(layout.style))
            errors.push(`layout ${index + 1} style must be compact or expanded`);
        if (layout.appearance !== undefined) {
            const appearance = layout.appearance;
            if (!appearance || Array.isArray(appearance) || typeof appearance !== 'object' ||
                Object.keys(appearance).some(key => !['position', 'controlSize', 'width', 'opacity', 'cornerRadius', 'animations'].includes(key))) {
                errors.push(`layout ${index + 1} appearance contains unsupported fields`);
            } else {
                if (appearance.position !== undefined && !['left', 'right'].includes(appearance.position))
                    errors.push(`layout ${index + 1} position must be left or right`);
                if (appearance.controlSize !== undefined && !['small', 'normal', 'large'].includes(appearance.controlSize))
                    errors.push(`layout ${index + 1} controlSize must be small, normal, or large`);
                if (appearance.width !== undefined && (!Number.isInteger(appearance.width) || appearance.width < 300 || appearance.width > 520))
                    errors.push(`layout ${index + 1} width must be an integer from 300 to 520`);
                if (appearance.opacity !== undefined && (!Number.isInteger(appearance.opacity) || appearance.opacity < 50 || appearance.opacity > 100))
                    errors.push(`layout ${index + 1} opacity must be an integer from 50 to 100`);
                if (appearance.cornerRadius !== undefined && (!Number.isInteger(appearance.cornerRadius) || appearance.cornerRadius < 0 || appearance.cornerRadius > 40))
                    errors.push(`layout ${index + 1} cornerRadius must be an integer from 0 to 40`);
                if (appearance.animations !== undefined && typeof appearance.animations !== 'boolean')
                    errors.push(`layout ${index + 1} animations must be a boolean`);
            }
        }
    }
    return {valid: errors.length === 0, errors, value: errors.length ? null : clone(value)};
}

export function saveControlCenterLayout(documentText, name, controls, style, appearance = {}) {
    const parsed = validateControlCenterLayouts(documentText);
    if (!parsed.valid) throw new TypeError(parsed.errors.join('; '));
    if (parsed.value.layouts.length >= MAX_LAYOUTS &&
        !parsed.value.layouts.some(item => item.name.toLowerCase() === name.toLowerCase()))
        throw new RangeError(`at most ${MAX_LAYOUTS} saved layouts are supported`);
    const candidate = {version: 1, layouts: parsed.value.layouts.filter(item => item.name.toLowerCase() !== name.toLowerCase())};
    candidate.layouts.push({name, controls: [...controls], style, appearance: {...appearance}});
    const validated = validateControlCenterLayouts(JSON.stringify(candidate));
    if (!validated.valid) throw new TypeError(validated.errors.join('; '));
    return JSON.stringify(validated.value);
}
