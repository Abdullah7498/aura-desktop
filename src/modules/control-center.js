import Clutter from 'gi://Clutter';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import St from 'gi://St';
import {ControlCenterServices} from './control-center-services.js';
import * as Shell51 from '../compat/shell51.js';

const TITLES = Object.freeze({
    network: 'Wi-Fi', bluetooth: 'Bluetooth', volume: 'Volume', brightness: 'Brightness',
    battery: 'Battery', 'power-profile': 'Power Profile', 'dark-mode': 'Dark Mode',
    'night-light': 'Night Light', 'do-not-disturb': 'Do Not Disturb', airplane: 'Airplane Mode',
    media: 'Media', recording: 'Screen Recording', focus: 'Focus Mode', performance: 'Aura Performance',
});

/** A configurable native panel menu that delegates to GNOME and desktop D-Bus services. */
export class AuraControlCenter {
    constructor(lifecycle, theme, config, settings) {
        this._lifecycle = lifecycle;
        this._theme = theme;
        this._config = config;
        this._settings = settings;
        this._refreshers = new Map();
        this._panelButton = Shell51.panelButton('Aura Control Center');
        this._panelButton.accessible_name = 'Aura Control Center';
        this._panelButton.add_child(new St.Icon({icon_name: 'view-grid-symbolic', style_class: 'system-status-icon'}));
        Shell51.addPanelIndicator(lifecycle, 'aura-desktop-control-center', this._panelButton, 0,
            config.controlCenterPosition);

        this._statusLabel = new St.Label({text: '', style_class: 'dim-label', x_expand: true});
        this._services = new ControlCenterServices(lifecycle, settings,
            key => this._refresh(key), message => this._showStatus(message), config.controlCenterControls);
        this._buildMenu();
        lifecycle.add(() => this._theme.reset(this._panelButton.menu.actor));
    }

    _buildMenu() {
        const menu = this._panelButton.menu;
        const openMenu = menu.open.bind(menu);
        const closeMenu = menu.close.bind(menu);
        const animate = this._config.controlCenterAnimations && this._theme.animationDuration('controlCenter') > 0;
        menu.open = params => openMenu({...(params ?? {}), animate: animate && params?.animate !== false});
        menu.close = params => {
            if (typeof params === 'boolean')
                return closeMenu({animate: params && animate});
            return closeMenu({...(params ?? {}), animate: animate && params?.animate !== false});
        };
        const header = new PopupMenu.PopupBaseMenuItem({reactive: false, can_focus: false});
        const headerBox = new St.BoxLayout({x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        const heading = new St.Label({text: 'Aura Control Center', x_expand: true});
        heading.add_style_class_name('heading');
        headerBox.add_child(heading);
        const layoutButton = new St.Button({label: this._config.controlCenterLayout === 'expanded' ? 'Compact' : 'Expanded',
            can_focus: true, accessible_name: 'Change control center layout', style_class: 'button'});
        this._lifecycle.connect(layoutButton, 'clicked', () => this._settings.set_string('control-center-layout',
            this._config.controlCenterLayout === 'expanded' ? 'compact' : 'expanded'));
        headerBox.add_child(layoutButton);
        header.add_child(headerBox);
        menu.addMenuItem(header);
        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        for (const key of this._config.controlCenterControls)
            this._buildControl(key);

        const statusRow = new PopupMenu.PopupBaseMenuItem({reactive: false, can_focus: false});
        statusRow.add_child(this._statusLabel);
        menu.addMenuItem(statusRow);
        this._theme.styleControlCenter(menu.actor, this._config);
        menu.actor.set_width(this._config.controlCenterWidth);
    }

    _row(key, subtitle = '') {
        const item = new PopupMenu.PopupBaseMenuItem({reactive: false, can_focus: false});
        const box = new St.BoxLayout({vertical: true, x_expand: true, style_class: 'aura-control-row'});
        const minHeight = {small: 32, normal: 44, large: 58}[this._config.controlCenterControlSize];
        box.set_style(`min-height: ${minHeight}px;`);
        const title = new St.Label({text: TITLES[key], x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        box.add_child(title);
        const details = new St.Label({text: subtitle, x_expand: true, style_class: 'dim-label'});
        details.visible = this._config.controlCenterLayout === 'expanded' && !!subtitle;
        box.add_child(details);
        item.add_child(box);
        return {item, box, title, details};
    }

    _button(row, label, callback, {disabled = false, active = false} = {}) {
        const button = new St.Button({label, can_focus: !disabled, reactive: !disabled,
            accessible_name: label, style_class: active ? 'button suggested-action' : 'button'});
        if (disabled) button.add_style_class_name('insensitive');
        this._lifecycle.connect(button, 'clicked', callback);
        row.box.add_child(button);
        return button;
    }

    _refresh(key) {
        const refresh = this._refreshers.get(key);
        if (refresh) refresh();
    }

    _buildControl(key) {
        switch (key) {
        case 'network': this._buildNetwork(); break;
        case 'bluetooth': this._buildBluetooth(); break;
        case 'volume': this._buildVolume(); break;
        case 'brightness': this._buildBrightness(); break;
        case 'battery': this._buildBattery(); break;
        case 'power-profile': this._buildPowerProfile(); break;
        case 'dark-mode': this._buildToggle(key, () => this._services.darkMode,
            value => this._services.darkMode = value); break;
        case 'night-light': this._buildToggle(key, () => this._services.nightLightEnabled,
            value => this._services.nightLightEnabled = value, () => this._services.nightLightSupported); break;
        case 'do-not-disturb': this._buildToggle(key, () => this._services.doNotDisturb,
            value => this._services.doNotDisturb = value); break;
        case 'airplane': this._buildAirplane(); break;
        case 'media': this._buildMedia(); break;
        case 'recording': this._buildRecording(); break;
        case 'focus': this._buildToggle(key, () => this._services.focusMode,
            value => this._services.focusMode = value, null, 'Suppresses notification banners; restores their previous setting when turned off.'); break;
        case 'performance': this._buildPerformance(); break;
        default: break;
        }
    }

    _buildNetwork() {
        const row = this._row('network', 'Uses NetworkManager; denied requests remain under system policy.');
        const button = this._button(row, '', () => this._services.toggleWifi());
        this._button(row, 'Networks', () => this._openSystemQuickSettings());
        const refresh = () => {
            const enabled = this._services.wirelessEnabled;
            button.label = enabled === null ? 'Unavailable' : enabled ? 'On' : 'Off';
            button.reactive = enabled !== null;
            button.accessible_name = enabled === null ? 'Wi-Fi unavailable' : `Turn Wi-Fi ${enabled ? 'off' : 'on'}`;
        };
        this._refreshers.set('network', refresh); refresh(); this._panelButton.menu.addMenuItem(row.item);
    }

    _buildBluetooth() {
        const row = this._row('bluetooth', 'Uses the active BlueZ adapter when available.');
        const button = this._button(row, '', () => this._services.toggleBluetooth());
        this._button(row, 'Devices', () => this._openSystemQuickSettings());
        const refresh = () => {
            const enabled = this._services.bluetoothEnabled;
            button.label = enabled === null ? 'Unavailable' : enabled ? 'On' : 'Off';
            button.reactive = enabled !== null;
            button.accessible_name = enabled === null ? 'Bluetooth unavailable' : `Turn Bluetooth ${enabled ? 'off' : 'on'}`;
        };
        this._refreshers.set('bluetooth', refresh); refresh(); this._panelButton.menu.addMenuItem(row.item);
    }

    _buildSlider(key, getter, setter, suffix = '%') {
        const row = this._row(key === 'volume' ? 'volume' : 'brightness',
            key === 'volume' ? 'Adjusts GNOME Shell’s shared mixer.' : 'Uses GNOME Shell’s brightness manager.');
        const slider = Shell51.createSlider(getter() ?? 0);
        slider.accessible_name = TITLES[key];
        const sliderHeight = {small: 26, normal: 34, large: 44}[this._config.controlCenterControlSize];
        const sliderBin = new St.Bin({child: slider, x_expand: true, y_align: Clutter.ActorAlign.CENTER,
            reactive: true, can_focus: true, height: sliderHeight});
        row.box.add_child(sliderBin);
        const valueLabel = new St.Label({x_align: Clutter.ActorAlign.END, style_class: 'dim-label'});
        row.box.add_child(valueLabel);
        let syncing = false;
        this._lifecycle.connect(slider, 'notify::value', () => { if (!syncing) setter(slider.value); });
        const refresh = () => {
            const value = getter();
            slider.reactive = value !== null;
            if (value !== null) {
                syncing = true; slider.value = value; syncing = false;
                valueLabel.text = `${Math.round(value * 100)}${suffix}`;
            } else valueLabel.text = 'Unavailable';
        };
        this._refreshers.set(key, refresh); refresh(); this._panelButton.menu.addMenuItem(row.item);
    }

    _buildVolume() { this._buildSlider('volume', () => this._services.volumeValue, value => this._services.volumeValue = value); }
    _buildBrightness() { this._buildSlider('brightness', () => this._services.brightnessValue, value => this._services.brightnessValue = value); }

    _buildBattery() {
        const row = this._row('battery', 'Read-only status from UPower.');
        const state = new St.Label({x_align: Clutter.ActorAlign.END});
        row.box.add_child(state);
        const refresh = () => {
            const percent = this._services.batteryPercent;
            state.text = percent ? `${this._services.batteryCharging ? 'Charging · ' : ''}${percent}%` : 'Unavailable';
        };
        this._refreshers.set('battery', refresh); refresh(); this._panelButton.menu.addMenuItem(row.item);
    }

    _buildPowerProfile() {
        const row = this._row('power-profile', 'Selects a profile offered by Power Profiles Daemon.');
        const holder = new St.BoxLayout({x_expand: true, style_class: 'aura-profile-options'});
        const buttons = new Map();
        for (const profile of ['power-saver', 'balanced', 'performance']) {
            const button = new St.Button({label: profile === 'power-saver' ? 'Saver' : profile,
                can_focus: true, style_class: 'button'});
            this._lifecycle.connect(button, 'clicked', () => this._services.choosePowerProfile(profile));
            holder.add_child(button); buttons.set(profile, button);
        }
        const unavailable = new St.Label({text: 'Unavailable', style_class: 'dim-label'});
        holder.add_child(unavailable);
        row.box.add_child(holder);
        const refresh = () => {
            const active = this._services.powerProfile;
            const available = this._services.powerProfileOptions;
            unavailable.visible = available.length === 0;
            for (const [profile, button] of buttons) {
                button.visible = available.includes(profile);
                if (profile === active) button.add_style_class_name('suggested-action');
                else button.remove_style_class_name('suggested-action');
            }
            if (!active) row.details.text = 'Power Profiles Daemon unavailable.';
        };
        this._refreshers.set('power-profile', refresh); refresh(); this._panelButton.menu.addMenuItem(row.item);
    }

    _buildToggle(key, getter, setter, available = null, subtitle = 'Uses GNOME’s native settings.') {
        const row = this._row(key, subtitle);
        const button = this._button(row, '', () => setter(!getter()));
        const refresh = () => {
            const supported = available ? available() : true;
            const active = getter();
            button.label = !supported ? 'Unavailable' : active ? 'On' : 'Off';
            button.reactive = supported;
            button.accessible_name = !supported ? `${TITLES[key]} unavailable` : `Turn ${TITLES[key]} ${active ? 'off' : 'on'}`;
            if (active) button.add_style_class_name('suggested-action');
            else button.remove_style_class_name('suggested-action');
        };
        this._refreshers.set(key, refresh); refresh(); this._panelButton.menu.addMenuItem(row.item);
    }

    _buildAirplane() {
        this._buildToggle('airplane', () => this._services.airplaneEnabled,
            value => this._services.toggleAirplane(), () => this._services.airplaneSupported,
            'Uses GNOME Settings Daemon rfkill; hardware blocks cannot be overridden.');
    }

    _buildMedia() {
        const row = this._row('media', 'MPRIS playback controls.');
        const label = new St.Label({x_expand: true}); row.box.add_child(label);
        const buttons = new St.BoxLayout(); row.box.add_child(buttons);
        const makeButton = (icon, name, action) => {
            const button = new St.Button({child: new St.Icon({icon_name: icon}), accessible_name: name,
                can_focus: true, style_class: 'button'});
            this._lifecycle.connect(button, 'clicked', action); buttons.add_child(button); return button;
        };
        makeButton('media-skip-backward-symbolic', 'Previous track', () => this._services.mediaStep('Previous'));
        const toggle = makeButton('media-playback-start-symbolic', 'Play or pause', () => this._services.toggleMedia());
        makeButton('media-skip-forward-symbolic', 'Next track', () => this._services.mediaStep('Next'));
        const refresh = () => {
            label.text = this._services.mediaAvailable ? this._services.mediaTitle : 'No media player';
            for (const button of buttons.get_children()) button.reactive = this._services.mediaAvailable;
            toggle.child.icon_name = this._services.mediaPlaying ? 'media-playback-pause-symbolic' : 'media-playback-start-symbolic';
        };
        this._refreshers.set('media', refresh); refresh(); this._panelButton.menu.addMenuItem(row.item);
    }

    _buildRecording() {
        const row = this._row('recording', 'Opens GNOME’s screen recording interface.');
        const state = new St.Label({x_expand: true}); row.box.add_child(state);
        const button = this._button(row, '', () => this._services.recording
            ? this._services.stopRecording() : this._services.openRecordingUI());
        const refresh = () => {
            const active = this._services.recording;
            state.text = active ? 'Recording' : 'Idle';
            button.label = active ? 'Stop' : 'Open';
            button.accessible_name = active ? 'Stop screen recording' : 'Open GNOME screen recording';
        };
        this._refreshers.set('recording', refresh); refresh(); this._panelButton.menu.addMenuItem(row.item);
    }

    _buildPerformance() {
        const row = this._row('performance', 'Changes Aura’s performance profile.');
        const options = new St.BoxLayout({x_expand: true}); row.box.add_child(options);
        for (const profile of ['lite', 'balanced', 'ultra']) {
            const button = new St.Button({label: profile[0].toUpperCase() + profile.slice(1), can_focus: true, style_class: 'button'});
            this._lifecycle.connect(button, 'clicked', () => this._settings.set_string('performance-profile', profile));
            options.add_child(button);
        }
        const refresh = () => {
            for (const button of options.get_children()) {
                const active = button.label.toLowerCase() === this._services.performanceProfile;
                if (active) button.add_style_class_name('suggested-action');
                else button.remove_style_class_name('suggested-action');
            }
        };
        this._refreshers.set('performance', refresh); refresh(); this._panelButton.menu.addMenuItem(row.item);
    }

    _showStatus(text) {
        this._statusLabel.text = text;
    }

    _openSystemQuickSettings() {
        this._panelButton.menu.close();
        Shell51.openSystemQuickSettings();
    }
}
