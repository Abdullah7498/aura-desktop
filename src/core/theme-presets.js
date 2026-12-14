function preset(id, light, dark, overrides = {}) {
    const base = {
        version: 1,
        preset: id,
        appearance: 'system',
        adaptiveAccent: false,
        tokens: {
            accentLight: light.accent,
            accentDark: dark.accent,
            backgroundLight: light.background,
            backgroundDark: dark.background,
            foregroundLight: light.foreground,
            foregroundDark: dark.foreground,
            borderColorLight: light.border ?? '#d8d5df',
            borderColorDark: dark.border ?? '#45414f',
            opacity: 0.94,
            cornerRadius: 20,
            borderWidth: 1,
            shadow: 'none',
            fontFamily: 'Adwaita Sans',
            fontSize: 13,
            fontWeight: 500,
            spacing: 8,
            gap: 6,
            iconSize: 40,
            animationDuration: 160,
        },
        components: {
            dock: {}, panel: {cornerRadius: 14, borderWidth: 1, spacing: 10},
            popover: {}, island: {}, controlCenter: {}, widget: {},
        },
    };
    return deepFreeze(merge(base, overrides));
}

function merge(base, override) {
    const result = {...base};
    for (const [key, value] of Object.entries(override)) {
        if (value && typeof value === 'object' && !Array.isArray(value))
            result[key] = merge(base[key] ?? {}, value);
        else
            result[key] = value;
    }
    return result;
}

function deepFreeze(value) {
    if (value && typeof value === 'object') {
        Object.freeze(value);
        for (const child of Object.values(value))
            deepFreeze(child);
    }
    return value;
}

export const THEME_PRESETS = Object.freeze({
    signature: preset('signature',
        {accent: '#5144B7', background: '#F4F2F8', foreground: '#24212B', border: '#D8D3E2'},
        {accent: '#B5A6FF', background: '#17151D', foreground: '#F5F1FB', border: '#4B4558'},
        {tokens: {opacity: 0.92, cornerRadius: 22}}),
    glass: preset('glass',
        {accent: '#176E91', background: '#EFF5F8', foreground: '#182A35', border: '#C7DAE2'},
        {accent: '#75D2F2', background: '#121C24', foreground: '#ECF6FA', border: '#3B5867'},
        {tokens: {opacity: 0.78, cornerRadius: 24, shadow: 'subtle'}}),
    mono: preset('mono',
        {accent: '#292929', background: '#F4F4F2', foreground: '#171717', border: '#C9C9C6'},
        {accent: '#E8E8E4', background: '#151515', foreground: '#F4F4F0', border: '#555550'},
        {tokens: {opacity: 0.98, cornerRadius: 12, borderWidth: 1, shadow: 'none'}}),
    frost: preset('frost',
        {accent: '#245E9A', background: '#EFF7FC', foreground: '#192A3C', border: '#CADCEB'},
        {accent: '#91C9FF', background: '#111D2B', foreground: '#ECF5FF', border: '#3E5871'},
        {tokens: {opacity: 0.9, cornerRadius: 18}}),
    developer: preset('developer',
        {accent: '#126B59', background: '#EDF4F1', foreground: '#152720', border: '#C5D8D0'},
        {accent: '#53D8B3', background: '#101714', foreground: '#E3F2EB', border: '#385548'},
        {appearance: 'dark', tokens: {fontFamily: 'Monospace', fontSize: 13, cornerRadius: 12, opacity: 0.96}}),
    zen: preset('zen',
        {accent: '#9B5A3C', background: '#F7F1E9', foreground: '#30271F', border: '#E2D3C2'},
        {accent: '#E3A982', background: '#201B17', foreground: '#F4EDE5', border: '#554437'},
        {tokens: {opacity: 0.96, cornerRadius: 18, spacing: 10, gap: 8, shadow: 'none'}}),
    fluent: preset('fluent',
        {accent: '#315CD6', background: '#F1F4FA', foreground: '#20263A', border: '#D2D8E7'},
        {accent: '#9CB4FF', background: '#171B27', foreground: '#F0F2FA', border: '#454F68'},
        {tokens: {opacity: 0.93, cornerRadius: 16, borderWidth: 1, gap: 8}}),
});
