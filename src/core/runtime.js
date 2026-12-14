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
import Gio from 'gi://Gio';
import {applyPerformanceSettings} from './performance.js';
import {CommandFocusTimer} from './command-focus-timer.js';
import {AuraWidgets} from '../modules/widgets.js';
import {AuraSnap} from '../modules/snap.js';
import {AuraSpaces} from '../modules/spaces.js';
import {AuraCanvas, AuraContext, AuraFocus, AuraFocusNotifications, AuraEdge, AuraFlow, AuraMorph, AuraSafe, restoreSnapshot} from '../modules/task09.js';
import {validateCanvas, validateContext, validateEdge, validateFlow} from './innovations-model.js';
import {isValidShortcut} from './config.js';
import {focusNotificationRequired, refreshAction} from './refresh-policy.js';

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
            if (settings.get_boolean('safe-enabled')) {
                try {
                    if (restoreSnapshot(settings)) {
                        const recovered = this._readConfiguration(settings);
                        this._focusTimer = new CommandFocusTimer(settings);
                        this._start(settings, recovered, true);
                        return;
                    }
                } catch (restoreError) {
                    reportAuraError(restoreError, {module: 'safe', phase: 'restore'});
                }
            }
            this._interfaceSettings = null;
        }
    }

    _readConfiguration(settings) {
        const layout = validatedSettings(settings);
        for (const [key, value] of [['canvas-shortcut', settings.get_strv('canvas-shortcut')[0] ?? ''],
            ['focus-shortcut', settings.get_strv('focus-shortcut')[0] ?? ''],
            ['edge-shortcut', settings.get_strv('edge-shortcut')[0] ?? '']]) {
            if (!isValidShortcut(value)) throw new Error(`Invalid ${key} accelerator`);
        }
        for (const [key, validate] of [['canvas-layout', validateCanvas], ['context-rules', validateContext],
            ['edge-config', validateEdge], ['flow-rules', validateFlow]]) {
            const checked = validate(settings.get_string(key));
            if (!checked.valid) throw new Error(`Invalid ${key}: ${checked.errors.join('; ')}`);
        }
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
        const animateMorph = !initial && this._morphPending && settings.get_boolean('morph-enabled') &&
            !Shell51.reducedMotion(this._interfaceSettings);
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
        if (settings.get_boolean('canvas-enabled'))
            modules.register('canvas', scope => new AuraCanvas(scope, theme, settings));
        if (settings.get_boolean('context-enabled'))
            modules.register('context', scope => new AuraContext(scope, settings));
        if (settings.get_boolean('focus-enabled'))
            modules.register('focus', scope => new AuraFocus(scope, settings, this._focusTimer));
        if (focusNotificationRequired({controlCenterEnabled: layout.controlCenterEnabled,
            commandEnabled: layout.commandEnabled, focusEnabled: settings.get_boolean('focus-enabled'),
            focusMode: settings.get_boolean('control-center-focus-mode')}))
            modules.register('focus-notifications', scope => new AuraFocusNotifications(scope, settings));
        if (settings.get_boolean('edge-enabled'))
            modules.register('edge', scope => new AuraEdge(scope, theme, settings));
        if (settings.get_boolean('flow-enabled'))
            modules.register('flow', scope => new AuraFlow(scope, settings, this._focusTimer));
        if (settings.get_boolean('safe-enabled'))
            modules.register('safe', scope => new AuraSafe(scope, settings, () => {
                try { this._readConfiguration(settings); return true; } catch (_) { return false; }
            }));
        if (settings.get_boolean('morph-enabled'))
            modules.register('morph', scope => new AuraMorph(scope, settings.get_int('morph-duration'), animateMorph));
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
        this._morphPending = false;
        lifecycle.connect(settings, 'changed', (_settings, key) => {
            let action = refreshAction(key);
            if (key === 'control-center-focus-mode') {
                const required = focusNotificationRequired({controlCenterEnabled: layout.controlCenterEnabled,
                    commandEnabled: layout.commandEnabled, focusEnabled: settings.get_boolean('focus-enabled'),
                    focusMode: settings.get_boolean('control-center-focus-mode')});
                const owns = modules.activeModules.includes('focus-notifications');
                if (required && !owns) {
                    const notifications = new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'});
                    settings.set_boolean('control-center-focus-restore-banners', notifications.get_boolean('show-banners'));
                    notifications.run_dispose();
                }
                if (required !== owns) action = 'restart';
            }
            this._scheduleRefresh(action);
        });
        lifecycle.connect(this._interfaceSettings, 'changed::color-scheme', () => this._scheduleRefresh());
        lifecycle.connect(this._interfaceSettings, 'changed::enable-animations', () => this._scheduleRefresh());
        this._adaptiveProvider?.refresh();
        this._lastPreset = settings.get_string('theme-preset');
    }

    _refresh(restart = true) {
        const nextPreset = this._settings?.get_string('theme-preset');
        this._morphPending = Boolean(this._lastPreset && nextPreset && this._lastPreset !== nextPreset);
        let config;
        try {
            config = this._readConfiguration(this._settings);
        } catch (error) {
            reportAuraError(error, {module: 'configuration', phase: 'validate'});
            if (this._settings?.get_boolean('safe-enabled')) {
                try { restoreSnapshot(this._settings); } catch (restoreError) {
                    reportAuraError(restoreError, {module: 'safe', phase: 'restore'});
                }
            }
            return;
        }
        if (!restart) return;
        const settings = this._settings;
        this.disable({preserveAdaptive: true});
        this._start(settings, config);
        this._lastPreset = settings.get_string('theme-preset');
    }

    _scheduleRefresh(action = 'restart') {
        if (action === 'none') return;
        if (action === 'restart') this._refreshRequiresRestart = true;
        if (this._refreshSource)
            return;
        this._refreshSource = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._refreshSource = 0;
            const restart = this._refreshRequiresRestart;
            this._refreshRequiresRestart = false;
            this._refresh(restart);
            return GLib.SOURCE_REMOVE;
        });
    }

    _cancelScheduledRefresh() {
        if (!this._refreshSource)
            return;
        GLib.source_remove(this._refreshSource);
        this._refreshSource = 0;
        this._refreshRequiresRestart = false;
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
