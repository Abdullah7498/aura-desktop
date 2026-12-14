export const WIDGET_IDS = Object.freeze(['clock', 'calendar', 'battery', 'cpu', 'memory', 'media', 'notes', 'focus']);
export const DEFAULT_WIDGETS = Object.freeze(['clock', 'calendar', 'battery', 'media', 'notes', 'focus']);
/** Clock has minute precision; Focus needs a more frequent countdown refresh. */
export function widgetTickInterval(ids) {
    return ids.includes('focus') ? 15 : ids.includes('clock') ? 30 : 60;
}
const clone = value => JSON.parse(JSON.stringify(value));

export const DEFAULT_WIDGET_LAYOUT = Object.freeze({
    clock: {x: 0.03, y: 0.06, width: 240, height: 92},
    calendar: {x: 0.03, y: 0.19, width: 270, height: 300},
    battery: {x: 0.82, y: 0.06, width: 230, height: 92},
    cpu: {x: 0.82, y: 0.19, width: 230, height: 90},
    memory: {x: 0.82, y: 0.33, width: 230, height: 90},
    media: {x: 0.82, y: 0.47, width: 280, height: 110},
    notes: {x: 0.32, y: 0.76, width: 360, height: 170},
    focus: {x: 0.42, y: 0.06, width: 220, height: 82},
});

export function validateWidgetLayout(text) {
    if (typeof text !== 'string' || text.length > 8192)
        return {valid: false, errors: ['Widget layout must be JSON no larger than 8 KiB'], value: null};
    if (!text) return {valid: true, errors: [], value: clone(DEFAULT_WIDGET_LAYOUT)};
    let parsed;
    try { parsed = JSON.parse(text); }
    catch (error) { return {valid: false, errors: [`Invalid widget layout JSON: ${error.message}`], value: null}; }
    const errors = [];
    if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object' || parsed.version !== 1 ||
        Object.keys(parsed).some(key => !['version', 'widgets'].includes(key)) ||
        !parsed.widgets || Array.isArray(parsed.widgets) || typeof parsed.widgets !== 'object')
        return {valid: false, errors: ['Widget layout must contain version 1 and a widgets object'], value: null};
    const result = {};
    for (const [id, rect] of Object.entries(parsed.widgets)) {
        if (!WIDGET_IDS.includes(id)) { errors.push(`Unsupported widget: ${id}`); continue; }
        if (!rect || Array.isArray(rect) || typeof rect !== 'object' ||
            Object.keys(rect).some(key => !['x', 'y', 'width', 'height'].includes(key))) {
            errors.push(`${id} has unsupported layout fields`); continue;
        }
        if (typeof rect.x !== 'number' || !Number.isFinite(rect.x) || rect.x < 0 || rect.x > 1 ||
            typeof rect.y !== 'number' || !Number.isFinite(rect.y) || rect.y < 0 || rect.y > 1)
            errors.push(`${id} position must use normalized coordinates from 0 to 1`);
        if (!Number.isInteger(rect.width) || rect.width < 140 || rect.width > 640 ||
            !Number.isInteger(rect.height) || rect.height < 70 || rect.height > 640)
            errors.push(`${id} dimensions must be width 140–640 and height 70–640`);
        result[id] = {x: rect.x, y: rect.y, width: rect.width, height: rect.height};
    }
    return {valid: errors.length === 0, errors,
        value: errors.length ? null : {version: 1, widgets: result}};
}

export function saveWidgetPosition(text, id, rect) {
    if (!WIDGET_IDS.includes(id)) throw new TypeError(`Unsupported widget: ${id}`);
    const current = validateWidgetLayout(text);
    if (!current.valid) throw new TypeError(current.errors.join('; '));
    const next = current.value.widgets ?? clone(DEFAULT_WIDGET_LAYOUT);
    next[id] = {...rect};
    const document = JSON.stringify({version: 1, widgets: next});
    const validated = validateWidgetLayout(document);
    if (!validated.valid) throw new TypeError(validated.errors.join('; '));
    return document;
}
