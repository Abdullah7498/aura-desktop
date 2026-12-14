import {THEME_PRESETS} from './theme-presets.js';

const PROFILE_DURATION = Object.freeze({lite: 70, balanced: 160, ultra: 260});

function shadowCss(shadow) {
    return shadow === 'subtle' ? '0 4px 18px rgba(0, 0, 0, 0.14)' :
        shadow === 'medium' ? '0 8px 26px rgba(0, 0, 0, 0.2)' : 'none';
}

/** Apply the selected performance preset, then user overrides, to resolved theme tokens. */
export function applyPerformanceSettings(theme, config) {
    const presetDuration = PROFILE_DURATION[config.performanceProfile] ?? PROFILE_DURATION.balanced;
    const themeDuration = theme.tokens.animationDuration;
    const explicitThemeDuration = themeDuration !== THEME_PRESETS[theme.preset].tokens.animationDuration;
    const requestedDuration = config.performanceAnimationDuration >= 0 ?
        config.performanceAnimationDuration : explicitThemeDuration ? themeDuration : presetDuration;
    const duration = theme.reducedMotion ? 0 : requestedDuration;
    const components = Object.fromEntries(Object.entries(theme.components).map(([name, value]) => {
        let shadow = value.shadow;
        if (config.performanceShadowMode === 'off' ||
            (config.performanceShadowMode === 'profile' && config.performanceProfile === 'lite'))
            shadow = 'none';
        else if (config.performanceShadowMode === 'on' && shadow === 'none')
            shadow = 'subtle';
        else if (config.performanceShadowMode === 'profile' && config.performanceProfile === 'ultra')
            shadow = 'medium';
        const componentDuration = !theme.reducedMotion && value.animationDuration !== themeDuration ?
            value.animationDuration : duration;
        return [name, {...value, animationDuration: componentDuration, shadow, shadowCss: shadowCss(shadow)}];
    }));
    const tokens = {...theme.tokens, animationDuration: duration};
    if (config.performanceShadowMode === 'off' ||
        (config.performanceShadowMode === 'profile' && config.performanceProfile === 'lite'))
        tokens.shadow = 'none';
    else if (config.performanceShadowMode === 'profile' && config.performanceProfile === 'ultra')
        tokens.shadow = 'medium';
    else if (config.performanceShadowMode === 'on' && tokens.shadow === 'none')
        tokens.shadow = 'subtle';
    return {...theme, tokens, components};
}
