import {validateSpacesDocument, findSpacesProfile} from '../core/spaces-model.js';
import * as Shell51 from '../compat/shell51.js';

/** Applies explicit workspace profiles and app-to-workspace rules through Mutter. */
export class AuraSpaces {
    constructor(lifecycle, settings, {applyOnStart = false} = {}) {
        this._lifecycle = lifecycle; this._settings = settings;
        lifecycle.connect(settings, 'changed::spaces-active-profile', () => this._applyActive());
        lifecycle.connect(settings, 'changed::spaces-profiles', () => this._applyActive());
        Shell51.connectWindowCreated(lifecycle, (_display, window) => this._placeCreatedWindow(window, lifecycle));
        if (applyOnStart) this._applyActive();
    }

    _activeProfile() {
        const document = validateSpacesDocument(this._settings.get_string('spaces-profiles'));
        if (!document.valid) return null;
        return findSpacesProfile(JSON.stringify(document.value), this._settings.get_string('spaces-active-profile'));
    }

    _applyActive() {
        const profile = this._activeProfile();
        if (!profile) return;
        Shell51.activateWorkspace(0);
        const rules = new Map(profile.rules.map(rule => [rule.appId, rule.workspace - 1]));
        for (const window of Shell51.normalWindows()) {
            const appId = Shell51.windowApplicationId(window);
            const workspace = rules.get(appId);
            if (workspace !== undefined && workspace < Shell51.workspaceState().count)
                Shell51.moveWindowToWorkspace(window, workspace);
        }
    }

    _placeCreatedWindow(window, lifecycle) {
        lifecycle.timeout(250, () => {
            if (!Shell51.isNormalWindow(window)) return;
            const profile = this._activeProfile();
            if (!profile) return;
            const appId = Shell51.windowApplicationId(window);
            const rule = profile.rules.find(item => item.appId === appId);
            if (!rule) return;
            if (rule.workspace <= Shell51.workspaceState().count)
                Shell51.moveWindowToWorkspace(window, rule.workspace - 1);
        }, Shell51.timeoutSource);
    }
}
