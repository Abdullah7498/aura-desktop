const PROFILE_DURATION = Object.freeze({lite: 70, balanced: 160, ultra: 260});

function shadowCss(shadow) {
    return shadow === 'subtle' ? '0 4px 18px rgba(0, 0, 0, 0.14)' :
        shadow === 'medium' ? '0 8px 26px rgba(0, 0, 0, 0.2)' : 'none';
}

/** Apply the selected performance preset, then user overrides, to resolved theme tokens. */
export function applyPerformanceSettings(theme, config) {
    const presetDuration = PROFILE_DURATION[config.performanceProfile] ?? PROFILE_DURATION.balanced;
    const requestedDuration = config.performanceAnimationDuration >= 0 ?
        config.performanceAnimationDuration : presetDuration;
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
        return [name, {...value, animationDuration: duration, shadow, shadowCss: shadowCss(shadow)}];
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
