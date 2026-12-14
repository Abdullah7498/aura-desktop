import {CONTROL_CENTER_CONTROLS, validateControlCenterLayouts} from './control-center-model.js';
import {validateCommandDocument} from './command-model.js';
import {DEFAULT_WIDGETS, WIDGET_IDS, validateWidgetLayout} from './widgets-model.js';
import {DEFAULT_SPACES_DOCUMENT, validateSpacesDocument} from './spaces-model.js';

export const SNAP_LAYOUT_IDS = Object.freeze(['left', 'right', 'top', 'bottom', 'top-left', 'top-right', 'bottom-left', 'bottom-right']);

export const DEFAULTS = Object.freeze({
    dockPosition: 'bottom',
    dockLayout: 'floating',
    dockMonitor: -1,
    dockIconSize: 56,
    dockAutohide: true,
    dockIntelligentHide: false,
    dockMagnify: false,
    dockEnabled: true,
    toggleDockShortcut: '<Super><Shift>d',
    panelStyle: 'floating',
    panelHeight: 36,
    panelMargin: 8,
    panelShowWorkspaces: true,
    panelShowAppMenu: true,
    panelEnabled: true,
    panelComponentOrder: ['workspaces', 'applications'],
    performanceProfile: 'balanced',
    performanceAnimationDuration: -1,
    performanceShadowMode: 'profile',
    islandEnabled: true,
    islandPosition: 'top-center',
    islandWidth: 360,
    islandHeight: 48,
    islandShape: 'capsule',
    islandCornerRadius: 24,
    islandOpacity: 94,
    islandAnimationDuration: 160,
    islandDisplayDuration: 3200,
    islandMprisEnabled: true,
    islandVolumeEnabled: true,
    islandBrightnessEnabled: true,
    islandBatteryEnabled: true,
    islandBluetoothEnabled: true,
    islandTimerEnabled: true,
    islandNotificationsEnabled: true,
    islandRecordingEnabled: true,
    toggleIslandShortcut: '<Super><Shift>i',
    islandPriorityMpris: 90,
    islandPriorityVolume: 60,
    islandPriorityBrightness: 55,
    islandPriorityBattery: 65,
    islandPriorityBluetooth: 50,
    islandPriorityTimer: 80,
    islandPriorityNotifications: 70,
    islandPriorityRecording: 85,
    controlCenterEnabled: true,
    controlCenterPosition: 'right',
    controlCenterLayout: 'expanded',
    controlCenterControlSize: 'normal',
    controlCenterWidth: 380,
    controlCenterOpacity: 94,
    controlCenterCornerRadius: 20,
    controlCenterAnimations: true,
    controlCenterControls: [...CONTROL_CENTER_CONTROLS],
    controlCenterSavedLayouts: '',
    controlCenterFocusMode: false,
    controlCenterFocusRestoreBanners: true,
    commandEnabled: true,
    commandShortcut: '<Super><Shift>space',
    commandWidth: 720,
    commandOpacity: 96,
    commandCornerRadius: 20,
    commandAnimations: true,
    commandFileSearch: false,
    commandDocuments: '',
    commandFocusDeadline: '',
    widgetsEnabled: true,
    widgetIds: [...DEFAULT_WIDGETS],
    widgetLayout: '',
    widgetOpacity: 92,
    widgetCornerRadius: 18,
    widgetSampleInterval: 5,
    widgetNotes: '',
    widgetEditShortcut: '<Super><Shift>w',
    snapEnabled: true,
    snapGap: 12,
    snapAutoTile: false,
    snapShortcuts: ['<Super><Alt>Left', '<Super><Alt>Right', '<Super><Alt>Up', '<Super><Alt>Down',
        '<Super><Alt>u', '<Super><Alt>i', '<Super><Alt>j', '<Super><Alt>k'],
    snapFloatShortcut: '<Super><Alt>f',
    spacesEnabled: true,
    spacesProfiles: DEFAULT_SPACES_DOCUMENT,
    spacesActiveProfile: 'Work',
});

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export function validateConfig(input) {
    const errors = [];
    const value = {...DEFAULTS, ...input};
    if (!['top', 'bottom', 'left', 'right'].includes(value.dockPosition))
        errors.push('dockPosition must be top, bottom, left, or right');
    if (!['floating', 'attached'].includes(value.dockLayout))
        errors.push('dockLayout must be floating or attached');
    if (!Number.isInteger(value.dockMonitor) || value.dockMonitor < -1 || value.dockMonitor > 7)
        errors.push('dockMonitor must be -1 (primary) or a monitor index from 0 to 7');
    if (!Number.isInteger(value.dockIconSize) || value.dockIconSize < 36 || value.dockIconSize > 88)
        errors.push('dockIconSize must be an integer from 36 to 88');
    if (typeof value.dockAutohide !== 'boolean')
        errors.push('dockAutohide must be a boolean');
    if (typeof value.dockIntelligentHide !== 'boolean' || typeof value.dockMagnify !== 'boolean')
        errors.push('dockIntelligentHide and dockMagnify must be booleans');
    if (typeof value.dockEnabled !== 'boolean' || typeof value.panelEnabled !== 'boolean')
        errors.push('dockEnabled and panelEnabled must be booleans');
    if (!['floating', 'attached'].includes(value.panelStyle))
        errors.push('panelStyle must be floating or attached');
    if (!Number.isInteger(value.panelHeight) || value.panelHeight < 28 || value.panelHeight > 64)
        errors.push('panelHeight must be an integer from 28 to 64');
    if (!Number.isInteger(value.panelMargin) || value.panelMargin < 0 || value.panelMargin > 48)
        errors.push('panelMargin must be an integer from 0 to 48');
    if (typeof value.panelShowWorkspaces !== 'boolean' || typeof value.panelShowAppMenu !== 'boolean')
        errors.push('panel component visibility values must be booleans');
    if (!['lite', 'balanced', 'ultra'].includes(value.performanceProfile))
        errors.push('performanceProfile must be lite, balanced, or ultra');
    if (!Number.isInteger(value.performanceAnimationDuration) ||
        value.performanceAnimationDuration < -1 || value.performanceAnimationDuration > 500)
        errors.push('performanceAnimationDuration must be -1 (profile default) or an integer from 0 to 500');
    if (!['profile', 'off', 'on'].includes(value.performanceShadowMode))
        errors.push('performanceShadowMode must be profile, off, or on');
    if (typeof value.islandEnabled !== 'boolean')
        errors.push('islandEnabled must be a boolean');
    if (!['top-center', 'top-left', 'top-right', 'bottom-center'].includes(value.islandPosition))
        errors.push('islandPosition is not supported');
    if (!Number.isInteger(value.islandWidth) || value.islandWidth < 260 || value.islandWidth > 620)
        errors.push('islandWidth must be an integer from 260 to 620');
    if (!Number.isInteger(value.islandHeight) || value.islandHeight < 40 || value.islandHeight > 120)
        errors.push('islandHeight must be an integer from 40 to 120');
    if (!['capsule', 'rounded'].includes(value.islandShape))
        errors.push('islandShape must be capsule or rounded');
    if (!Number.isInteger(value.islandCornerRadius) || value.islandCornerRadius < 0 || value.islandCornerRadius > 48)
        errors.push('islandCornerRadius must be an integer from 0 to 48');
    if (!Number.isInteger(value.islandOpacity) || value.islandOpacity < 50 || value.islandOpacity > 100)
        errors.push('islandOpacity must be an integer from 50 to 100');
    if (!Number.isInteger(value.islandAnimationDuration) || value.islandAnimationDuration < 0 || value.islandAnimationDuration > 500)
        errors.push('islandAnimationDuration must be an integer from 0 to 500');
    if (!Number.isInteger(value.islandDisplayDuration) || value.islandDisplayDuration < 1000 || value.islandDisplayDuration > 10000)
        errors.push('islandDisplayDuration must be an integer from 1000 to 10000');
    for (const key of ['islandMprisEnabled', 'islandVolumeEnabled', 'islandBrightnessEnabled', 'islandBatteryEnabled',
        'islandBluetoothEnabled', 'islandTimerEnabled', 'islandNotificationsEnabled', 'islandRecordingEnabled']) {
        if (typeof value[key] !== 'boolean') errors.push(`${key} must be a boolean`);
    }
    for (const key of ['islandPriorityMpris', 'islandPriorityVolume', 'islandPriorityBrightness', 'islandPriorityBattery',
        'islandPriorityBluetooth', 'islandPriorityTimer', 'islandPriorityNotifications', 'islandPriorityRecording']) {
        if (!Number.isInteger(value[key]) || value[key] < 0 || value[key] > 100)
            errors.push(`${key} must be an integer from 0 to 100`);
    }
    if (typeof value.toggleIslandShortcut !== 'string' ||
        !/^(<[^<>]+>)*[A-Za-z0-9][A-Za-z0-9_-]*$/.test(value.toggleIslandShortcut))
        errors.push('toggleIslandShortcut must be a valid accelerator string');
    if (!Array.isArray(value.panelComponentOrder) || value.panelComponentOrder.length !== 2 ||
        new Set(value.panelComponentOrder).size !== 2 ||
        value.panelComponentOrder.some(item => !['workspaces', 'applications'].includes(item)))
        errors.push('panelComponentOrder must order workspaces and applications exactly once');
    if (typeof value.toggleDockShortcut !== 'string' ||
        !/^(<[^<>]+>)*[A-Za-z0-9][A-Za-z0-9_-]*$/.test(value.toggleDockShortcut))
        errors.push('toggleDockShortcut must be a valid accelerator string');
    if (typeof value.controlCenterEnabled !== 'boolean')
        errors.push('controlCenterEnabled must be a boolean');
    if (typeof value.controlCenterFocusMode !== 'boolean' || typeof value.controlCenterFocusRestoreBanners !== 'boolean')
        errors.push('Control Center focus flags must be booleans');
    if (!['left', 'right'].includes(value.controlCenterPosition))
        errors.push('controlCenterPosition must be left or right');
    if (!['compact', 'expanded'].includes(value.controlCenterLayout))
        errors.push('controlCenterLayout must be compact or expanded');
    if (!['small', 'normal', 'large'].includes(value.controlCenterControlSize))
        errors.push('controlCenterControlSize must be small, normal, or large');
    if (!Number.isInteger(value.controlCenterWidth) || value.controlCenterWidth < 300 || value.controlCenterWidth > 520)
        errors.push('controlCenterWidth must be an integer from 300 to 520');
    if (!Number.isInteger(value.controlCenterOpacity) || value.controlCenterOpacity < 50 || value.controlCenterOpacity > 100)
        errors.push('controlCenterOpacity must be an integer from 50 to 100');
    if (!Number.isInteger(value.controlCenterCornerRadius) || value.controlCenterCornerRadius < 0 || value.controlCenterCornerRadius > 40)
        errors.push('controlCenterCornerRadius must be an integer from 0 to 40');
    if (typeof value.controlCenterAnimations !== 'boolean')
        errors.push('controlCenterAnimations must be a boolean');
    if (!Array.isArray(value.controlCenterControls) || new Set(value.controlCenterControls).size !== value.controlCenterControls.length ||
        value.controlCenterControls.some(key => !CONTROL_CENTER_CONTROLS.includes(key)))
        errors.push('controlCenterControls must contain unique supported control ids');
    if (typeof value.controlCenterSavedLayouts !== 'string' ||
        !validateControlCenterLayouts(value.controlCenterSavedLayouts).valid)
        errors.push('controlCenterSavedLayouts must be valid declarative layout JSON');
    if (typeof value.commandEnabled !== 'boolean' || typeof value.commandAnimations !== 'boolean' ||
        typeof value.commandFileSearch !== 'boolean')
        errors.push('Command enable, animation, and file search flags must be booleans');
    if (typeof value.commandShortcut !== 'string' ||
        !/^(<[^<>]+>)*[A-Za-z0-9][A-Za-z0-9_-]*$/.test(value.commandShortcut))
        errors.push('commandShortcut must be a valid accelerator string');
    if (!Number.isInteger(value.commandWidth) || value.commandWidth < 480 || value.commandWidth > 900)
        errors.push('commandWidth must be an integer from 480 to 900');
    if (!Number.isInteger(value.commandOpacity) || value.commandOpacity < 50 || value.commandOpacity > 100)
        errors.push('commandOpacity must be an integer from 50 to 100');
    if (!Number.isInteger(value.commandCornerRadius) || value.commandCornerRadius < 0 || value.commandCornerRadius > 40)
        errors.push('commandCornerRadius must be an integer from 0 to 40');
    if (typeof value.commandDocuments !== 'string' || !validateCommandDocument(value.commandDocuments).valid)
        errors.push('commandDocuments must be valid declarative JSON with authorized app actions');
    if (typeof value.commandFocusDeadline !== 'string' ||
        (value.commandFocusDeadline !== '' && !/^\d{13}$/.test(value.commandFocusDeadline)))
        errors.push('commandFocusDeadline must be empty or a Unix timestamp in milliseconds');
    if (typeof value.widgetsEnabled !== 'boolean' || !Array.isArray(value.widgetIds) ||
        new Set(value.widgetIds).size !== value.widgetIds.length || value.widgetIds.some(id => !WIDGET_IDS.includes(id)))
        errors.push('widgetIds must contain unique supported widget IDs and widgetsEnabled must be boolean');
    if (typeof value.widgetLayout !== 'string' || !validateWidgetLayout(value.widgetLayout).valid)
        errors.push('widgetLayout must be valid bounded widget layout JSON');
    if (!Number.isInteger(value.widgetOpacity) || value.widgetOpacity < 50 || value.widgetOpacity > 100)
        errors.push('widgetOpacity must be an integer from 50 to 100');
    if (!Number.isInteger(value.widgetCornerRadius) || value.widgetCornerRadius < 0 || value.widgetCornerRadius > 40)
        errors.push('widgetCornerRadius must be an integer from 0 to 40');
    if (!Number.isInteger(value.widgetSampleInterval) || value.widgetSampleInterval < 2 || value.widgetSampleInterval > 30)
        errors.push('widgetSampleInterval must be an integer from 2 to 30 seconds');
    if (typeof value.widgetNotes !== 'string' || value.widgetNotes.length > 8192 || value.widgetNotes.includes('\0'))
        errors.push('widgetNotes must be local text no longer than 8 KiB');
    if (typeof value.widgetEditShortcut !== 'string' || !/^(<[^<>]+>)*[A-Za-z0-9][A-Za-z0-9_-]*$/.test(value.widgetEditShortcut))
        errors.push('widgetEditShortcut must be a valid accelerator string');
    if (typeof value.snapEnabled !== 'boolean' || typeof value.snapAutoTile !== 'boolean')
        errors.push('Snap enable and auto-tile flags must be booleans');
    if (!Number.isInteger(value.snapGap) || value.snapGap < 0 || value.snapGap > 64)
        errors.push('snapGap must be an integer from 0 to 64 pixels');
    if (!Array.isArray(value.snapShortcuts) || value.snapShortcuts.length !== SNAP_LAYOUT_IDS.length ||
        value.snapShortcuts.some(shortcut => typeof shortcut !== 'string' || !/^(<[^<>]+>)*[A-Za-z0-9][A-Za-z0-9_-]*$/.test(shortcut)))
        errors.push('snapShortcuts must provide eight valid accelerators in the documented layout order');
    if (typeof value.snapFloatShortcut !== 'string' || !/^(<[^<>]+>)*[A-Za-z0-9][A-Za-z0-9_-]*$/.test(value.snapFloatShortcut))
        errors.push('snapFloatShortcut must be a valid accelerator string');
    if (typeof value.spacesEnabled !== 'boolean') errors.push('spacesEnabled must be boolean');
    const spaces = typeof value.spacesProfiles === 'string' ? validateSpacesDocument(value.spacesProfiles) : {valid: false, value: null};
    if (!spaces.valid) errors.push('spacesProfiles must be valid workspaces, app groups, and placement rules');
    if (typeof value.spacesActiveProfile !== 'string' || !spaces.value?.profiles.some(profile => profile.name === value.spacesActiveProfile))
        errors.push('spacesActiveProfile must name a profile in spacesProfiles');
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
