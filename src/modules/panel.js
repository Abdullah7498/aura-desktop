import St from 'gi://St';
import * as Shell51 from '../compat/shell51.js';

/** Styles GNOME's existing panel and adds optional, Aura-owned native indicators. */
export class AuraPanel {
    constructor(lifecycle, config, theme) {
        this._panel = Shell51.topPanel();
        this._theme = theme;
        this._config = config;
        this._panel.add_style_class_name('aura-signature-panel');
        this._panel.add_style_class_name(config.panelStyle === 'attached' ? 'aura-panel-attached' : 'aura-panel-floating');
        lifecycle.add(() => {
            this._panel.remove_style_class_name('aura-signature-panel');
            this._panel.remove_style_class_name('aura-panel-attached');
            this._panel.remove_style_class_name('aura-panel-floating');
            this._theme.reset(this._panel);
        });
        this._theme.stylePanel(this._panel, config);
        this._addComponents(lifecycle);
    }

    _addComponents(lifecycle) {
        const order = this._config.panelComponentOrder;
        if (this._config.panelShowWorkspaces) {
            const indicator = Shell51.panelButton('Aura Workspaces');
            const label = new St.Label({style_class: 'aura-workspace-indicator', y_align: 1});
            indicator.add_child(label);
            Shell51.addPanelIndicator(lifecycle, 'aura-desktop-workspaces', indicator, order.indexOf('workspaces'), 'left');
            const update = () => {
                const state = Shell51.workspaceState();
                label.text = `${state.index} / ${state.count}`;
                indicator.accessible_name = `Workspace ${state.index} of ${state.count}`;
            };
            update();
            Shell51.connectWorkspaceChanges(lifecycle, update);
            Shell51.addPanelMenuItem(indicator, 'Previous Workspace', () => {
                const {index, count} = Shell51.workspaceState();
                Shell51.activateWorkspace((index - 2 + count) % count);
            });
            Shell51.addPanelMenuItem(indicator, 'Next Workspace', () => {
                const {index, count} = Shell51.workspaceState();
                Shell51.activateWorkspace(index % count);
            });
        }
        if (this._config.panelShowAppMenu) {
            const indicator = Shell51.panelButton('Aura Applications');
            indicator.add_child(new St.Icon({icon_name: 'view-app-grid-symbolic', style_class: 'system-status-icon'}));
            Shell51.addPanelIndicator(lifecycle, 'aura-desktop-applications', indicator, order.indexOf('applications'), 'left');
            Shell51.addPanelMenuItem(indicator, 'Show Applications', () => Shell51.showApplications());
        }
    }
}
