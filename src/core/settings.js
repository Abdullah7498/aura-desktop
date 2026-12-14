import {validateConfig} from './config.js';
import {THEME_PRESETS} from './theme-presets.js';
import {exportThemeDocument, parseThemeJson} from './theme-config.js';

export function readSettings(settings) {
    return {
        dockPosition: ['top', 'bottom', 'left', 'right'][settings.get_int('dock-position')] ?? 'bottom',
        dockLayout: settings.get_string('dock-layout'),
        dockMonitor: settings.get_int('dock-monitor'),
        dockIconSize: settings.get_int('dock-icon-size'),
        dockAutohide: settings.get_boolean('dock-autohide'),
        dockIntelligentHide: settings.get_boolean('dock-intelligent-hide'),
        dockMagnify: settings.get_boolean('dock-magnify'),
        dockEnabled: settings.get_boolean('dock-enabled'),
        toggleDockShortcut: settings.get_strv('toggle-dock')[0] ?? '',
        panelStyle: settings.get_string('panel-style'),
        panelHeight: settings.get_int('panel-height'),
        panelMargin: settings.get_int('panel-margin'),
        panelShowWorkspaces: settings.get_boolean('panel-show-workspaces'),
        panelShowAppMenu: settings.get_boolean('panel-show-app-menu'),
        panelEnabled: settings.get_boolean('panel-enabled'),
        panelComponentOrder: settings.get_strv('panel-component-order'),
        performanceProfile: settings.get_string('performance-profile'),
        performanceAnimationDuration: settings.get_int('performance-animation-duration'),
        performanceShadowMode: settings.get_string('performance-shadow-mode'),
        islandEnabled: settings.get_boolean('island-enabled'),
        islandPosition: ['top-center', 'top-left', 'top-right', 'bottom-center'][settings.get_int('island-position')] ?? 'top-center',
        islandWidth: settings.get_int('island-width'),
        islandHeight: settings.get_int('island-height'),
        islandShape: settings.get_string('island-shape'),
        islandCornerRadius: settings.get_int('island-corner-radius'),
        islandOpacity: settings.get_int('island-opacity'),
        islandAnimationDuration: settings.get_int('island-animation-duration'),
        islandDisplayDuration: settings.get_int('island-display-duration'),
        islandMprisEnabled: settings.get_boolean('island-mpris-enabled'),
        islandVolumeEnabled: settings.get_boolean('island-volume-enabled'),
        islandBrightnessEnabled: settings.get_boolean('island-brightness-enabled'),
        islandBatteryEnabled: settings.get_boolean('island-battery-enabled'),
        islandBluetoothEnabled: settings.get_boolean('island-bluetooth-enabled'),
        islandTimerEnabled: settings.get_boolean('island-timer-enabled'),
        islandNotificationsEnabled: settings.get_boolean('island-notifications-enabled'),
        islandRecordingEnabled: settings.get_boolean('island-recording-enabled'),
        toggleIslandShortcut: settings.get_strv('toggle-island')[0] ?? '',
        islandPriorityMpris: settings.get_int('island-priority-mpris'),
        islandPriorityVolume: settings.get_int('island-priority-volume'),
        islandPriorityBrightness: settings.get_int('island-priority-brightness'),
        islandPriorityBattery: settings.get_int('island-priority-battery'),
        islandPriorityBluetooth: settings.get_int('island-priority-bluetooth'),
        islandPriorityTimer: settings.get_int('island-priority-timer'),
        islandPriorityNotifications: settings.get_int('island-priority-notifications'),
        islandPriorityRecording: settings.get_int('island-priority-recording'),
        controlCenterEnabled: settings.get_boolean('control-center-enabled'),
        controlCenterPosition: settings.get_string('control-center-position'),
        controlCenterLayout: settings.get_string('control-center-layout'),
        controlCenterControlSize: settings.get_string('control-center-control-size'),
        controlCenterWidth: settings.get_int('control-center-width'),
        controlCenterOpacity: settings.get_int('control-center-opacity'),
        controlCenterCornerRadius: settings.get_int('control-center-corner-radius'),
        controlCenterAnimations: settings.get_boolean('control-center-animations'),
        controlCenterControls: settings.get_strv('control-center-controls'),
        controlCenterSavedLayouts: settings.get_string('control-center-saved-layouts'),
        controlCenterFocusMode: settings.get_boolean('control-center-focus-mode'),
        controlCenterFocusRestoreBanners: settings.get_boolean('control-center-focus-restore-banners'),
        commandEnabled: settings.get_boolean('command-enabled'),
        commandShortcut: settings.get_strv('toggle-command')[0] ?? '',
        commandWidth: settings.get_int('command-width'),
        commandOpacity: settings.get_int('command-opacity'),
        commandCornerRadius: settings.get_int('command-corner-radius'),
        commandAnimations: settings.get_boolean('command-animations'),
        commandFileSearch: settings.get_boolean('command-file-search'),
        commandDocuments: settings.get_string('command-documents'),
        commandFocusDeadline: settings.get_string('command-focus-deadline'),
        widgetsEnabled: settings.get_boolean('widgets-enabled'),
        widgetIds: settings.get_strv('widget-ids'),
        widgetLayout: settings.get_string('widget-layout'),
        widgetOpacity: settings.get_int('widget-opacity'),
        widgetCornerRadius: settings.get_int('widget-corner-radius'),
        widgetSampleInterval: settings.get_int('widget-sample-interval'),
        widgetNotes: settings.get_string('widget-notes'),
        widgetEditShortcut: settings.get_strv('widget-edit-shortcut')[0] ?? '',
        snapEnabled: settings.get_boolean('snap-enabled'),
        snapGap: settings.get_int('snap-gap'),
        snapAutoTile: settings.get_boolean('snap-auto-tile'),
        snapShortcuts: ['snap-left', 'snap-right', 'snap-top', 'snap-bottom', 'snap-top-left', 'snap-top-right', 'snap-bottom-left', 'snap-bottom-right']
            .map(key => settings.get_strv(key)[0] ?? ''),
        snapFloatShortcut: settings.get_strv('snap-float')[0] ?? '',
        spacesEnabled: settings.get_boolean('spaces-enabled'),
        spacesProfiles: settings.get_string('spaces-profiles'),
        spacesActiveProfile: settings.get_string('spaces-active-profile'),
        widgetsEnabled: settings.get_boolean('widgets-enabled'),
        widgetIds: settings.get_strv('widget-ids'),
        widgetLayout: settings.get_string('widget-layout'),
        widgetOpacity: settings.get_int('widget-opacity'),
        widgetCornerRadius: settings.get_int('widget-corner-radius'),
        widgetSampleInterval: settings.get_int('widget-sample-interval'),
        widgetNotes: settings.get_string('widget-notes'),
        widgetEditShortcut: settings.get_strv('widget-edit-shortcut')[0] ?? '',
        snapEnabled: settings.get_boolean('snap-enabled'),
        snapGap: settings.get_int('snap-gap'),
        snapAutoTile: settings.get_boolean('snap-auto-tile'),
        snapShortcuts: settings.get_strv('snap-shortcuts'),
        snapFloatShortcut: settings.get_strv('snap-float-shortcut')[0] ?? '',
        spacesEnabled: settings.get_boolean('spaces-enabled'),
        spacesProfiles: settings.get_string('spaces-profiles'),
        spacesActiveProfile: settings.get_string('spaces-active-profile'),
    };
}

export function validatedSettings(settings) {
    const result = validateConfig(readSettings(settings));
    if (!result.valid)
        throw new Error(`Invalid Aura settings: ${result.errors.join('; ')}`);
    return result.value;
}

export function readThemeDocument(settings) {
    const preset = settings.get_string('theme-preset');
    if (!Object.prototype.hasOwnProperty.call(THEME_PRESETS, preset))
        throw new Error(`Unknown Aura theme preset: ${preset}`);
    const appearance = settings.get_string('theme-appearance');
    const adaptiveAccent = settings.get_boolean('adaptive-accent');
    const saved = settings.get_string('theme-json');
    if (!saved)
        return exportThemeDocument(preset, appearance, adaptiveAccent);
    const parsed = parseThemeJson(saved);
    if (!parsed.valid)
        throw new Error(`Invalid saved theme: ${parsed.errors.join('; ')}`);
    if (parsed.value.preset !== preset)
        throw new Error('Saved theme preset does not match the selected preset');
    return {...parsed.value, appearance, adaptiveAccent};
}
