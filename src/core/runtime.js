import {Lifecycle} from './lifecycle.js';
import {ThemeEngine} from './theme.js';
import {readThemeDocument, validatedSettings} from './settings.js';
import {resolveTheme} from './theme-config.js';
import {ModuleManager} from './module-manager.js';
import {reportAuraError} from './errors.js';
import {FloatingDock} from '../modules/dock.js';
import {AuraPanel} from '../modules/panel.js';
import {AuraIsland} from '../modules/island.js';
import {AuraControlCenter} from '../modules/control-center.js';
import {AuraCommand} from '../modules/command.js';
import {AdaptiveAccent} from './adaptive-accent.js';
import * as Shell51 from '../compat/shell51.js';
import GLib from 'gi://GLib';
import {applyPerformanceSettings} from './performance.js';
import {CommandFocusTimer} from './command-focus-timer.js';
import {AuraWidgets} from '../modules/widgets.js';
import {AuraSnap} from '../modules/snap.js';
import {AuraSpaces} from '../modules/spaces.js';

export class AuraRuntime {
    constructor(extension) {
        this._extension = extension;
        this._lifecycle = null;
    }

    enable() {
        const settings = this._extension.getSettings();
        this._interfaceSettings = Shell51.desktopInterfaceSettings();
        this._adaptiveAccent = null;
        try {
            const config = this._readConfiguration(settings);
            this._focusTimer = new CommandFocusTimer(settings);
            this._start(settings, config, true);
        } catch (error) {
            this._focusTimer?.dispose(); this._focusTimer = null;
            reportAuraError(error, {module: 'configuration', phase: 'validate'});
            this._interfaceSettings = null;
        }
    }

    _readConfiguration(settings) {
        const layout = validatedSettings(settings);
        const document = readThemeDocument(settings);
        if (!document.adaptiveAccent)
            this._adaptiveAccent = null;
        const theme = applyPerformanceSettings(resolveTheme(document, {
            systemScheme: Shell51.systemColorScheme(this._interfaceSettings),
            reducedMotion: Shell51.reducedMotion(this._interfaceSettings),
            adaptiveAccent: this._adaptiveAccent,
        }), layout);
        return {layout, document, theme};
    }

    _start(settings, {layout, document, theme: resolvedTheme}, initial = false) {
        const lifecycle = new Lifecycle({onError: reportAuraError});
        lifecycle.add(() => this._cancelScheduledRefresh());
        const theme = new ThemeEngine(resolvedTheme);
        lifecycle.add(() => theme.clear());
        const modules = new ModuleManager(lifecycle);
        this._lifecycle = lifecycle;
        this._settings = settings;
        this._theme = theme;
        this._modules = modules;
        if (layout.panelEnabled)
            modules.register('panel', scope => new AuraPanel(scope, layout, theme));
        if (layout.dockEnabled)
            modules.register('dock', scope => new FloatingDock(scope, theme, layout, settings));
        if (layout.islandEnabled)
            modules.register('island', scope => new AuraIsland(scope, theme, layout, settings));
        if (layout.controlCenterEnabled)
            modules.register('control-center', scope => new AuraControlCenter(scope, theme, layout, settings));
        if (layout.commandEnabled)
            modules.register('command', scope => new AuraCommand(scope, theme, layout, settings, this._focusTimer));
        if (layout.widgetsEnabled)
            modules.register('widgets', scope => new AuraWidgets(scope, theme, layout, settings));
        if (layout.snapEnabled)
            modules.register('snap', scope => new AuraSnap(scope, layout, settings));
        if (layout.spacesEnabled)
            modules.register('spaces', scope => new AuraSpaces(scope, settings, {applyOnStart: initial}));
        if (document.adaptiveAccent) {
            modules.register('adaptive-colors', scope => {
                this._adaptiveProvider = new AdaptiveAccent(scope, this._interfaceSettings, accent => {
                    if (accent === this._adaptiveAccent)
                        return;
                    this._adaptiveAccent = accent;
                    this._refresh();
                }, document.appearance);
                return this._adaptiveProvider;
            });
        }
        modules.startAll();
        lifecycle.connect(settings, 'changed', () => this._scheduleRefresh());
        lifecycle.connect(this._interfaceSettings, 'changed::color-scheme', () => this._scheduleRefresh());
        lifecycle.connect(this._interfaceSettings, 'changed::enable-animations', () => this._scheduleRefresh());
        this._adaptiveProvider?.refresh();
    }

    _refresh() {
        let config;
        try {
            config = this._readConfiguration(this._settings);
        } catch (error) {
            reportAuraError(error, {module: 'configuration', phase: 'validate'});
            return;
        }
        const settings = this._settings;
        this.disable({preserveAdaptive: true});
        this._start(settings, config);
    }

    _scheduleRefresh() {
        if (this._refreshSource)
            return;
        this._refreshSource = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._refreshSource = 0;
            this._refresh();
            return GLib.SOURCE_REMOVE;
        });
    }

    _cancelScheduledRefresh() {
        if (!this._refreshSource)
            return;
        GLib.source_remove(this._refreshSource);
        this._refreshSource = 0;
    }

    disable({preserveAdaptive = false} = {}) {
        if (!this._lifecycle) {
            if (!preserveAdaptive) {
                this._adaptiveAccent = null;
                this._interfaceSettings = null;
            }
            return;
        }
        const lifecycle = this._lifecycle;
        this._lifecycle = null;
        if (!preserveAdaptive && this._focusTimer) {
            try { this._focusTimer.stop(); } catch (error) {
                reportAuraError(error, {module: 'command-focus-timer', phase: 'disable'});
            }
            this._focusTimer.dispose();
            this._focusTimer = null;
        }
        this._cancelScheduledRefresh();
        try { lifecycle.dispose(); } catch (error) {
            reportAuraError(error, {module: 'runtime', phase: 'disable'});
        } finally {
            this._theme?.clear();
            this._modules = null;
            this._theme = null;
            this._settings = null;
            this._adaptiveProvider = null;
            if (!preserveAdaptive) {
                this._adaptiveAccent = null;
                this._interfaceSettings = null;
            }
        }
    }
}
