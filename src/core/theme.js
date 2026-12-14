import {colorToRgba} from './config.js';

const SHADOW_CSS = Object.freeze({
    none: 'none',
    subtle: '0 4px 18px rgba(0, 0, 0, 0.14)',
    medium: '0 8px 26px rgba(0, 0, 0, 0.2)',
});

export function createDesignTokens(theme, component = 'dock') {
    const value = theme.components[component];
    return Object.freeze({
        accent: value.accentColor,
        accentTint: colorToRgba(value.accentColor, 0.12),
        foreground: value.foregroundColor,
        surface: value.surface,
        border: value.border,
        radius: `${value.cornerRadius}px`,
        shadow: SHADOW_CSS[value.shadow],
        fontFamily: value.fontFamily,
        fontSize: `${value.fontSize}px`,
        fontWeight: value.fontWeight,
        spacing: `${value.spacing}px`,
        gap: `${value.gap}px`,
        iconSize: value.iconSize,
        animationDuration: value.animationDuration,
    });
}

/** Applies validated tokens inline and restores exact pre-existing styles. */
export class ThemeEngine {
    constructor(theme) {
        this._theme = theme;
        this._originalStyles = new Map();
    }

    apply(actor, style) {
        if (!this._originalStyles.has(actor))
            this._originalStyles.set(actor, actor.get_style() ?? '');
        actor.set_style(style);
    }

    styleDock(actor, config = {}) {
        const token = createDesignTokens(this._theme, 'dock');
        const attached = config.dockLayout === 'attached';
        this.apply(actor, [
            `background-color: ${token.surface}`,
            `color: ${token.foreground}`,
            `border: ${token.border}`,
            `border-radius: ${attached ? '0' : token.radius}`,
            `box-shadow: ${token.shadow}`,
            `padding: ${token.spacing}`,
            `spacing: ${token.gap}`,
            `font-family: "${token.fontFamily}"`,
            `font-size: ${token.fontSize}`,
            `font-weight: ${token.fontWeight}`,
        ].join(';'));
    }

    styleButton(actor, dockIconSize) {
        const token = createDesignTokens(this._theme, 'dock');
        this.apply(actor, [
            `width: ${dockIconSize}px`,
            `height: ${dockIconSize}px`,
            `border-radius: ${token.radius}`,
            `background-color: ${token.accentTint}`,
        ].join(';'));
    }

    styleRunningIndicator(actor) {
        const token = createDesignTokens(this._theme, 'dock');
        this.apply(actor, `background-color: ${token.accent}; border-radius: 50%;`);
    }

    styleDockTooltip(actor) {
        const token = createDesignTokens(this._theme, 'dock');
        const value = this._theme.components.dock;
        this.apply(actor, [
            `background-color: ${token.foreground}`,
            `color: ${value.backgroundColor}`,
            `border-radius: ${token.radius}`,
            `font-family: "${token.fontFamily}"`,
            `font-size: ${token.fontSize}`,
            `font-weight: ${token.fontWeight}`,
        ].join(';'));
    }

    stylePanel(actor, config = {}) {
        const token = createDesignTokens(this._theme, 'panel');
        const floating = config.panelStyle !== 'attached';
        const margin = floating ? config.panelMargin ?? 8 : 0;
        this.apply(actor, [
            `background-color: ${token.surface}`,
            `color: ${token.foreground}`,
            floating ? `border: ${token.border}` : `border-bottom: ${token.border}`,
            `border-radius: ${floating ? token.radius : '0'}`,
            `box-shadow: ${token.shadow}`,
            `font-family: "${token.fontFamily}"`,
            `font-size: ${token.fontSize}`,
            `font-weight: ${token.fontWeight}`,
            `padding-left: ${token.spacing}`,
            `padding-right: ${token.spacing}`,
            `height: ${config.panelHeight ?? 36}px`,
            `margin-left: ${margin}px`,
            `margin-right: ${margin}px`,
            `margin-top: ${margin}px`,
        ].join(';'));
    }

    styleIsland(actor, config = {}) {
        const token = createDesignTokens(this._theme, 'island');
        const component = this._theme.components.island;
        const surface = colorToRgba(component.surfaceColor, (config.islandOpacity ?? 100) / 100);
        const radius = config.islandShape === 'capsule'
            ? `${Math.round(config.islandHeight / 2)}px` : `${config.islandCornerRadius}px`;
        this.apply(actor, [
            `background-color: ${surface}`,
            `color: ${token.foreground}`,
            `border: ${token.border}`,
            `border-radius: ${radius}`,
            `box-shadow: ${token.shadow}`,
            `padding: ${token.spacing}`,
            `spacing: ${token.gap}`,
            `font-family: "${token.fontFamily}"`,
            `font-size: ${token.fontSize}`,
            `font-weight: ${token.fontWeight}`,
        ].join(';'));
    }

    styleControlCenter(actor, config = {}) {
        const token = createDesignTokens(this._theme, 'controlCenter');
        const surface = colorToRgba(this._theme.components.controlCenter.surfaceColor,
            (config.controlCenterOpacity ?? 94) / 100);
        this.apply(actor, [
            `background-color: ${surface}`,
            `color: ${token.foreground}`,
            `border: ${token.border}`,
            `border-radius: ${config.controlCenterCornerRadius ?? 20}px`,
            `box-shadow: ${token.shadow}`,
            `padding: ${token.spacing}`,
            `spacing: ${token.gap}`,
            `font-family: "${token.fontFamily}"`,
            `font-size: ${token.fontSize}`,
            `font-weight: ${token.fontWeight}`,
        ].join(';'));
    }

    styleCommand(actor, config = {}) {
        const token = createDesignTokens(this._theme, 'popover');
        const surface = colorToRgba(this._theme.components.popover.surfaceColor,
            (config.commandOpacity ?? 96) / 100);
        this.apply(actor, [
            `background-color: ${surface}`, `color: ${token.foreground}`,
            `border: ${token.border}`, `border-radius: ${config.commandCornerRadius ?? 20}px`,
            `box-shadow: ${token.shadow}`, `font-family: "${token.fontFamily}"`,
            `font-size: ${token.fontSize}`, `font-weight: ${token.fontWeight}`,
        ].join(';'));
    }

    styleWidget(actor, config = {}) {
        const token = createDesignTokens(this._theme, 'widget');
        const surface = colorToRgba(this._theme.components.widget.surfaceColor,
            (config.widgetOpacity ?? 92) / 100);
        this.apply(actor, [
            `background-color: ${surface}`, `color: ${token.foreground}`,
            `border: ${token.border}`, `border-radius: ${config.widgetCornerRadius ?? 18}px`,
            `box-shadow: ${token.shadow}`, `padding: ${token.spacing}`, `spacing: ${token.gap}`,
            `font-family: "${token.fontFamily}"`, `font-size: ${token.fontSize}`,
            `font-weight: ${token.fontWeight}`,
        ].join(';'));
    }

    iconSize(component = 'dock') {
        return this._theme.components[component].iconSize;
    }

    spacing(component = 'dock') {
        return this._theme.components[component].spacing;
    }

    animationDuration(component = 'dock') {
        return this._theme.components[component].animationDuration;
    }

    motionDuration(component, requested, defaultRequested = 160) {
        if (this._theme.reducedMotion || !Number.isFinite(requested)) return 0;
        return Math.max(0, requested === defaultRequested ? this.animationDuration(component) : requested);
    }

    reset(actor) {
        if (!this._originalStyles.has(actor))
            return;
        try { actor.set_style(this._originalStyles.get(actor)); } catch (_) { /* Actor already destroyed. */ }
        this._originalStyles.delete(actor);
    }

    clear() {
        for (const actor of this._originalStyles.keys())
            this.reset(actor);
    }
}
