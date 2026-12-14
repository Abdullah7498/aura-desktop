export const DEFAULTS = Object.freeze({
    dockPosition: 'bottom',
    dockIconSize: 56,
    dockAutohide: true,
    toggleDockShortcut: '<Super><Shift>d',
});

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export function validateConfig(input) {
    const errors = [];
    const value = {...DEFAULTS, ...input};
    if (!['bottom', 'left', 'right'].includes(value.dockPosition))
        errors.push('dockPosition must be bottom, left, or right');
    if (!Number.isInteger(value.dockIconSize) || value.dockIconSize < 36 || value.dockIconSize > 88)
        errors.push('dockIconSize must be an integer from 36 to 88');
    if (typeof value.dockAutohide !== 'boolean')
        errors.push('dockAutohide must be a boolean');
    if (typeof value.toggleDockShortcut !== 'string' ||
        !/^(<[^<>]+>)*[A-Za-z0-9][A-Za-z0-9_-]*$/.test(value.toggleDockShortcut))
        errors.push('toggleDockShortcut must be a valid accelerator string');
    return {valid: errors.length === 0, errors, value};
}

export function colorToRgba(hex, alpha = 1) {
    if (typeof hex !== 'string' || !HEX_COLOR.test(hex))
        throw new TypeError('Expected a six-digit hexadecimal color');
    if (typeof alpha !== 'number' || !Number.isFinite(alpha) || alpha < 0 || alpha > 1)
        throw new RangeError('Alpha must be between 0 and 1');
    const channels = [1, 3, 5].map(offset => Number.parseInt(hex.slice(offset, offset + 2), 16));
    return `rgba(${channels[0]}, ${channels[1]}, ${channels[2]}, ${alpha})`;
}
