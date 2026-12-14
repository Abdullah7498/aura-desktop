const APP_ID = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}\.desktop$/;
const PROFILE = /^[\p{L}\p{N}][\p{L}\p{N} _-]{0,31}$/u;
const ids = value => Array.isArray(value) && value.length <= 24 && value.every(id => typeof id === 'string');
const document = (text, limit, fallback) => {
    if (typeof text !== 'string' || text.length > limit) return {valid: false, errors: ['Document is too large'], value: null};
    try { return {valid: true, errors: [], value: JSON.parse(text || JSON.stringify(fallback))}; }
    catch (error) { return {valid: false, errors: [`Invalid JSON: ${error.message}`], value: null}; }
};

export const DEFAULT_CANVAS = Object.freeze({version: 1, components: ['dock', 'panel', 'widgets', 'island', 'control-center']});
export const DEFAULT_CONTEXT = Object.freeze({version: 1, rules: []});
export const DEFAULT_EDGE = Object.freeze({version: 1, edge: 'left', shortcuts: []});
export const DEFAULT_FLOW = Object.freeze({version: 1, rules: []});

export function validateCanvas(text) {
    const parsed = document(text, 8192, DEFAULT_CANVAS); if (!parsed.valid) return parsed;
    const v = parsed.value;
    if (!v || v.version !== 1 || Object.keys(v).some(k => k !== 'version' && k !== 'components') ||
        !ids(v.components) || new Set(v.components).size !== v.components.length ||
        v.components.some(id => !['dock', 'panel', 'widgets', 'island', 'control-center', 'command'].includes(id)))
        return {valid: false, errors: ['Canvas must contain unique supported component ids'], value: null};
    return {valid: true, errors: [], value: {version: 1, components: [...v.components]}};
}
export function validateContext(text) {
    const parsed = document(text, 16384, DEFAULT_CONTEXT); if (!parsed.valid) return parsed;
    const v = parsed.value;
    if (!v || v.version !== 1 || Object.keys(v).some(k => !['version', 'rules'].includes(k)) || !Array.isArray(v.rules) || v.rules.length > 64)
        return {valid: false, errors: ['Context must contain at most 64 rules'], value: null};
    const seen = new Set();
    for (const [i, r] of v.rules.entries()) {
        if (!r || Object.keys(r).some(k => !['appId', 'workspace', 'profile'].includes(k)) ||
            (r.appId !== undefined && !APP_ID.test(r.appId)) ||
            (r.workspace !== undefined && (!Number.isInteger(r.workspace) || r.workspace < 1 || r.workspace > 32)) ||
            (r.appId === undefined && r.workspace === undefined) || !PROFILE.test(r.profile ?? ''))
            return {valid: false, errors: [`Invalid context rule ${i + 1}`], value: null};
        const key = `${r.appId ?? '*'}:${r.workspace ?? '*'}`;
        if (seen.has(key)) return {valid: false, errors: [`Duplicate context rule ${i + 1}`], value: null};
        seen.add(key);
    }
    return {valid: true, errors: [], value: {version: 1, rules: v.rules.map(r => ({...(r.appId ? {appId:r.appId} : {}),
        ...(r.workspace ? {workspace:r.workspace} : {}), profile:r.profile}))}};
}
export function validateEdge(text) {
    const parsed = document(text, 8192, DEFAULT_EDGE); if (!parsed.valid) return parsed;
    const v = parsed.value;
    if (!v || v.version !== 1 || Object.keys(v).some(k => !['version', 'edge', 'shortcuts'].includes(k)) ||
        !['left', 'right'].includes(v.edge) || !Array.isArray(v.shortcuts) || v.shortcuts.length > 12)
        return {valid: false, errors: ['Edge panel supports left/right and at most 12 shortcuts'], value: null};
    const seen = new Set();
    for (const item of v.shortcuts) {
        if (!item || Object.keys(item).some(k => !['appId', 'label'].includes(k)) || !APP_ID.test(item.appId ?? '') ||
            typeof item.label !== 'string' || item.label.length < 1 || item.label.length > 48 || seen.has(item.appId))
            return {valid: false, errors: ['Edge shortcuts require unique installed app ids and short labels'], value: null};
        seen.add(item.appId);
    }
    return {valid: true, errors: [], value: {version: 1, edge: v.edge, shortcuts: v.shortcuts.map(i => ({appId:i.appId,label:i.label}))}};
}
const TRIGGERS = ['workspace-changed', 'window-focused', 'focus-ended'];
const ACTIONS = ['apply-profile', 'start-focus', 'stop-focus', 'set-theme'];
export function validateFlow(text) {
    const parsed = document(text, 16384, DEFAULT_FLOW); if (!parsed.valid) return parsed;
    const v = parsed.value;
    if (!v || v.version !== 1 || Object.keys(v).some(k => !['version', 'rules'].includes(k)) || !Array.isArray(v.rules) || v.rules.length > 32)
        return {valid: false, errors: ['Flow supports at most 32 declarative rules'], value: null};
    for (const [i, r] of v.rules.entries()) {
        if (!r || Object.keys(r).some(k => !['when', 'appId', 'workspace', 'action', 'value'].includes(k)) ||
            !TRIGGERS.includes(r.when) || !ACTIONS.includes(r.action))
            return {valid: false, errors: [`Unsupported Flow rule ${i + 1}`], value: null};
        if (r.appId !== undefined && !APP_ID.test(r.appId)) return {valid: false, errors: [`Invalid app id in rule ${i + 1}`], value: null};
        if (r.workspace !== undefined && (!Number.isInteger(r.workspace) || r.workspace < 1 || r.workspace > 32))
            return {valid: false, errors: [`Invalid workspace in rule ${i + 1}`], value: null};
        if (r.action === 'apply-profile' && !PROFILE.test(r.value ?? '')) return {valid: false, errors: [`Invalid profile in rule ${i + 1}`], value: null};
        if (r.action === 'start-focus' && (!Number.isInteger(r.value) || r.value < 1 || r.value > 180))
            return {valid: false, errors: [`Focus duration in rule ${i + 1} must be 1–180 minutes`], value: null};
        if (r.action === 'set-theme' && !['signature','glass','mono','frost','developer','zen','fluent'].includes(r.value))
            return {valid: false, errors: [`Theme in rule ${i + 1} must be a built-in preset`], value: null};
    }
    return {valid: true, errors: [], value: {version: 1, rules: v.rules.map(r => ({...r}))}};
}
export function makeSnapshot(values, timestamp = Date.now()) {
    const json = JSON.stringify(values);
    if (!values || typeof values !== 'object' || Array.isArray(values) || json.length > 65536 || !Number.isSafeInteger(timestamp))
        throw new TypeError('Snapshot values are invalid or too large');
    return JSON.stringify({version: 1, timestamp, values: JSON.parse(json)});
}
export function validateSnapshot(text) {
    const parsed = document(text, 65536, null); if (!parsed.valid) return parsed;
    const v = parsed.value;
    if (!v || v.version !== 1 || !Number.isSafeInteger(v.timestamp) || !v.values || typeof v.values !== 'object' || Array.isArray(v.values) ||
        Object.keys(v).some(k => !['version', 'timestamp', 'values'].includes(k)))
        return {valid: false, errors: ['Invalid Aura Safe snapshot'], value: null};
    return {valid: true, errors: [], value: v};
}
