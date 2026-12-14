import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import * as Shell51 from '../compat/shell51.js';

const DBUS_PROPERTIES = 'org.freedesktop.DBus.Properties';

function proxyFor(lifecycle, bus, name, path, iface, onReady, onChanged = () => {}) {
    const cancellable = new Gio.Cancellable();
    Gio.DBusProxy.new_for_bus(bus, Gio.DBusProxyFlags.NONE, null, name, path, iface,
        cancellable, (_source, result) => {
            try {
                const proxy = Gio.DBusProxy.new_for_bus_finish(result);
                if (cancellable.is_cancelled()) return;
                const signal = proxy.connect('g-properties-changed', onChanged);
                const ownerSignal = proxy.connect('notify::g-name-owner', onChanged);
                lifecycle.add(() => {
                    try { proxy.disconnect(signal); } catch (_) {}
                    try { proxy.disconnect(ownerSignal); } catch (_) {}
                });
                onReady(proxy);
            } catch (error) {
                if (!cancellable.is_cancelled()) console.debug(`[Aura Control Center] ${name}: ${error.message}`);
            }
        });
    lifecycle.add(() => cancellable.cancel());
}

function setProperty(bus, name, path, iface, property, variant, cancellable, onError) {
    bus.call(name, path, DBUS_PROPERTIES, 'Set',
        new GLib.Variant('(ssv)', [iface, property, variant]), null,
        Gio.DBusCallFlags.NONE, 3000, cancellable, (_connection, result) => {
            try { bus.call_finish(result); } catch (error) { onError(error); }
        });
}

/** Bridges the Control Center to GNOME Shell and existing desktop D-Bus services. */
export class ControlCenterServices {
    constructor(lifecycle, settings, onChange, setStatus) {
        this._settings = settings;
        this._onChange = onChange;
        this._setStatus = setStatus;
        this._cancellable = new Gio.Cancellable();
        this._disposed = false;
        this.desktop = Shell51.desktopInterfaceSettings();
        this.notifications = new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'});
        this.nightLight = new Gio.Settings({schema_id: 'org.gnome.settings-daemon.plugins.color'});
        for (const [object, signal, control] of [
            [this.desktop, 'changed::color-scheme', 'dark-mode'], [this.notifications, 'changed::show-banners', 'do-not-disturb'],
            [this.nightLight, 'changed::night-light-enabled', 'night-light'],
            [settings, 'changed::performance-profile', 'performance'],
        ]) lifecycle.connect(object, signal, () => this._onChange(control));
        this._lastFocusMode = settings.get_boolean('control-center-focus-mode');
        if (this._lastFocusMode)
            this.notifications.set_boolean('show-banners', false);
        lifecycle.connect(settings, 'changed::control-center-focus-mode', () => {
            const active = settings.get_boolean('control-center-focus-mode');
            if (active && !this._lastFocusMode) {
                settings.set_boolean('control-center-focus-restore-banners', this.notifications.get_boolean('show-banners'));
                this.notifications.set_boolean('show-banners', false);
            } else if (!active && this._lastFocusMode) {
                this.notifications.set_boolean('show-banners', settings.get_boolean('control-center-focus-restore-banners'));
            }
            this._lastFocusMode = active;
            this._onChange('focus');
        });
        lifecycle.connect(this.notifications, 'changed::show-banners', () => {
            if (settings.get_boolean('control-center-focus-mode') && this.notifications.get_boolean('show-banners'))
                this.notifications.set_boolean('show-banners', false);
            this._onChange('do-not-disturb');
        });

        this._watchNetwork(lifecycle);
        this._watchBluetooth(lifecycle);
        this._watchBattery(lifecycle);
        this._watchPowerProfile(lifecycle);
        this._watchAirplane(lifecycle);
        this._watchBrightness(lifecycle);
        this._watchVolume(lifecycle);
        this._watchRecorder(lifecycle);
        this._watchMedia(lifecycle);
        lifecycle.add(() => {
            this._disposed = true;
            this._cancellable.cancel();
            this.desktop.run_dispose();
            this.notifications.run_dispose();
            this.nightLight.run_dispose();
        });
    }

    _watchNetwork(lifecycle) {
        proxyFor(lifecycle, Gio.BusType.SYSTEM, 'org.freedesktop.NetworkManager',
            '/org/freedesktop/NetworkManager', 'org.freedesktop.NetworkManager', proxy => {
                this._network = proxy; this._onChange('network');
            }, () => this._onChange('network'));
    }

    _watchBluetooth(lifecycle) {
        const bus = Gio.DBus.system;
        const readAdapter = () => {
            this._adapterPath = null;
            this._adapter = null;
            this._bluetoothPowered = null;
            bus.call('org.bluez', '/', 'org.freedesktop.DBus.ObjectManager', 'GetManagedObjects',
                null, new GLib.VariantType('(a{oa{sa{sv}}})'), Gio.DBusCallFlags.NONE, 1500,
                this._cancellable, (connection, result) => {
                    if (this._disposed) return;
                    try {
                        const objects = connection.call_finish(result).deep_unpack()[0];
                        this._adapterPath = Object.entries(objects).find(([, interfaces]) =>
                            Object.hasOwn(interfaces, 'org.bluez.Adapter1'))?.[0] ?? null;
                        this._adapter = this._adapterPath ? objects[this._adapterPath]['org.bluez.Adapter1'] : null;
                        this._bluetoothPowered = this._adapter?.Powered ?? null;
                    } catch (_) { /* BlueZ is optional and may disappear during this request. */ }
                    this._onChange('bluetooth');
                });
        };
        const id = bus.signal_subscribe('org.bluez', 'org.freedesktop.DBus.Properties',
            'PropertiesChanged', null, 'org.bluez.Adapter1', Gio.DBusSignalFlags.NONE,
            (_c, _sender, path, _iface, _member, params) => {
                if (path === this._adapterPath) {
                    const [iface, changed] = params.deep_unpack();
                    if (iface === 'org.bluez.Adapter1' && Object.hasOwn(changed, 'Powered'))
                        this._bluetoothPowered = changed.Powered;
                }
                this._onChange('bluetooth');
            });
        lifecycle.add(() => bus.signal_unsubscribe(id));
        const objectsAdded = bus.signal_subscribe('org.bluez', 'org.freedesktop.DBus.ObjectManager',
            'InterfacesAdded', '/', null, Gio.DBusSignalFlags.NONE,
            (_c, _sender, _path, _iface, _member, params) => {
                const [_objectPath, interfaces] = params.deep_unpack();
                if (Object.hasOwn(interfaces, 'org.bluez.Adapter1')) readAdapter();
            });
        lifecycle.add(() => bus.signal_unsubscribe(objectsAdded));
        const objectsRemoved = bus.signal_subscribe('org.bluez', 'org.freedesktop.DBus.ObjectManager',
            'InterfacesRemoved', '/', null, Gio.DBusSignalFlags.NONE,
            (_c, _sender, _path, _iface, _member, params) => {
                const [objectPath, interfaces] = params.deep_unpack();
                if (objectPath === this._adapterPath && interfaces.includes('org.bluez.Adapter1')) readAdapter();
            });
        lifecycle.add(() => bus.signal_unsubscribe(objectsRemoved));
        const ownerChanged = bus.signal_subscribe('org.freedesktop.DBus', 'org.freedesktop.DBus',
            'NameOwnerChanged', '/org/freedesktop/DBus', 'org.bluez', Gio.DBusSignalFlags.NONE,
            (_c, _sender, _path, _iface, _member, params) => {
                const [_name, _oldOwner, newOwner] = params.deep_unpack();
                if (newOwner) readAdapter();
                else {
                    this._adapterPath = null; this._adapter = null; this._bluetoothPowered = null;
                    this._onChange('bluetooth');
                }
            });
        lifecycle.add(() => bus.signal_unsubscribe(ownerChanged));
        readAdapter();
    }

    _watchBattery(lifecycle) {
        proxyFor(lifecycle, Gio.BusType.SYSTEM, 'org.freedesktop.UPower',
            '/org/freedesktop/UPower/devices/DisplayDevice', 'org.freedesktop.UPower.Device', proxy => {
                this._battery = proxy; this._onChange('battery');
            }, () => this._onChange('battery'));
    }

    _watchPowerProfile(lifecycle) {
        proxyFor(lifecycle, Gio.BusType.SYSTEM, 'org.freedesktop.UPower.PowerProfiles',
            '/org/freedesktop/UPower/PowerProfiles', 'org.freedesktop.UPower.PowerProfiles', proxy => {
                this._powerProfiles = proxy; this._onChange('power-profile');
            }, () => this._onChange('power-profile'));
    }

    _watchAirplane(lifecycle) {
        try {
            this._airplane = Shell51.rfkillManager();
            lifecycle.connect(this._airplane, 'notify::airplane-mode', () => this._onChange('airplane'));
            lifecycle.connect(this._airplane, 'notify::show-airplane-mode', () => this._onChange('airplane'));
            lifecycle.connect(this._airplane, 'notify::hw-airplane-mode', () => this._onChange('airplane'));
        } catch (_) { this._airplane = null; }
    }

    _watchBrightness(lifecycle) {
        try {
            this._brightness = Shell51.brightnessManager();
            const update = () => {
                if (this._brightnessScale)
                    this._brightnessScale.disconnect(this._brightnessSignal);
                this._brightnessScale = this._brightness.globalScale;
                this._brightnessSignal = this._brightnessScale?.connect('notify::value', () => this._onChange('brightness')) ?? 0;
                this._onChange('brightness');
            };
            lifecycle.connect(this._brightness, 'changed', update);
            lifecycle.add(() => {
                if (this._brightnessScale && this._brightnessSignal) {
                    try { this._brightnessScale.disconnect(this._brightnessSignal); } catch (_) {}
                }
            });
            update();
        } catch (_) { this._brightness = null; }
    }

    _watchVolume(lifecycle) {
        try {
            this._mixer = Shell51.volumeMixerControl();
            this._refreshSink = () => {
                if (this._sink) {
                    for (const id of this._sinkSignals) {
                        try { this._sink.disconnect(id); } catch (_) {}
                    }
                }
                this._sink = this._mixer.get_default_sink();
                this._sinkSignals = [];
                if (this._sink) {
                    this._sinkSignals = ['notify::volume', 'notify::is-muted'].map(name =>
                        this._sink.connect(name, () => this._onChange('volume')));
                }
                this._onChange('volume');
            };
            lifecycle.connect(this._mixer, 'default-sink-changed', this._refreshSink);
            lifecycle.connect(this._mixer, 'state-changed', this._refreshSink);
            lifecycle.add(() => {
                if (this._sink) for (const id of this._sinkSignals) {
                    try { this._sink.disconnect(id); } catch (_) {}
                }
            });
            this._refreshSink();
        } catch (_) { this._mixer = null; }
    }

    _watchRecorder(lifecycle) {
        try {
            this._recorder = Shell51.screenRecordingUI();
            lifecycle.connect(this._recorder, 'notify::screencast-in-progress', () => this._onChange('recording'));
        } catch (_) { this._recorder = null; }
    }

    _watchMedia(lifecycle) {
        const bus = Gio.DBus.session;
        const id = bus.signal_subscribe('org.freedesktop.DBus', 'org.freedesktop.DBus',
            'NameOwnerChanged', '/org/freedesktop/DBus', null, Gio.DBusSignalFlags.NONE,
            (_c, _sender, _path, _iface, _member, params) => {
                const [name, _old, owner] = params.deep_unpack();
                if (name.startsWith('org.mpris.MediaPlayer2.')) {
                    this._connectingMedia = null;
                    if (owner) this._mediaName = name;
                    else if (this._mediaName === name) this._mediaName = null;
                    this._connectMedia(lifecycle);
                }
            });
        lifecycle.add(() => bus.signal_unsubscribe(id));
        bus.call('org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus',
            'ListNames', null, new GLib.VariantType('(as)'), Gio.DBusCallFlags.NONE,
            -1, this._cancellable, (connection, result) => {
                if (this._disposed) return;
                try {
                    this._mediaName = connection.call_finish(result).deep_unpack()[0]
                        .find(name => name.startsWith('org.mpris.MediaPlayer2.')) ?? null;
                    this._connectMedia(lifecycle);
                } catch (_) { /* Session bus closing. */ }
            });
    }

    _connectMedia(lifecycle) {
        if (!this._mediaName) {
            this._disconnectMediaProxy();
            this._connectingMedia = null;
            this._onChange('media'); return;
        }
        if (this._mediaProxyName === this._mediaName || this._connectingMedia === this._mediaName) return;
        this._disconnectMediaProxy();
        const requestedName = this._mediaName;
        this._connectingMedia = requestedName;
        Gio.DBusProxy.new_for_bus(Gio.BusType.SESSION, Gio.DBusProxyFlags.NONE, null,
            requestedName, '/org/mpris/MediaPlayer2', 'org.mpris.MediaPlayer2.Player',
            this._cancellable, (source, result) => {
                try {
                    const proxy = Gio.DBusProxy.new_for_bus_finish(result);
                    if (this._mediaName !== requestedName) {
                        this._connectingMedia = null;
                        this._connectMedia(lifecycle);
                        return;
                    }
                    this._mediaProxy = proxy;
                    this._mediaProxyName = requestedName;
                    const signal = proxy.connect('g-properties-changed', () => this._onChange('media'));
                    this._mediaProxySignal = signal;
                    lifecycle.add(() => { try { proxy.disconnect(signal); } catch (_) {} });
                    this._onChange('media');
                } catch (_) {
                    if (this._mediaName !== requestedName) {
                        this._connectingMedia = null;
                        this._connectMedia(lifecycle);
                    } else {
                        this._mediaProxy = null; this._mediaProxyName = null; this._onChange('media');
                    }
                }
            });
    }

    _disconnectMediaProxy() {
        if (this._mediaProxy && this._mediaProxySignal) {
            try { this._mediaProxy.disconnect(this._mediaProxySignal); } catch (_) {}
        }
        this._mediaProxy = null;
        this._mediaProxyName = null;
        this._mediaProxySignal = 0;
    }

    get wirelessEnabled() { return this._network?.get_cached_property('WirelessEnabled')?.deep_unpack() ?? null; }
    get bluetoothEnabled() { return this._bluetoothPowered ?? null; }
    get batteryPercent() { return Math.round(this._battery?.get_cached_property('Percentage')?.deep_unpack() ?? 0); }
    get batteryCharging() { return [1, 5].includes(this._battery?.get_cached_property('State')?.deep_unpack()); }
    get powerProfile() { return this._powerProfiles?.get_cached_property('ActiveProfile')?.deep_unpack() ?? null; }
    get powerProfileOptions() {
        return (this._powerProfiles?.get_cached_property('Profiles')?.deep_unpack() ?? [])
            .map(profile => profile.Profile?.deep_unpack?.() ?? profile.Profile)
            .filter(profile => ['power-saver', 'balanced', 'performance'].includes(profile));
    }
    get airplaneSupported() { return this._airplane?.show_airplane_mode ?? false; }
    get airplaneEnabled() { return this._airplane?.airplane_mode ?? false; }
    get brightnessValue() { return this._brightness?.globalScale?.value ?? null; }
    set brightnessValue(value) { if (this._brightness?.globalScale) this._brightness.globalScale.value = value; }
    get volumeValue() {
        if (!this._sink || !this._mixer) return null;
        return this._sink.is_muted ? 0 : Math.min(1, this._sink.volume / this._mixer.get_vol_max_norm());
    }
    set volumeValue(value) {
        if (!this._sink || !this._mixer) return;
        this._sink.set_volume(value * this._mixer.get_vol_max_norm());
        this._sink.push_volume();
        if (this._sink.is_muted && value > 0) this._sink.change_is_muted(false);
    }
    get mediaTitle() {
        const metadata = this._mediaProxy?.get_cached_property('Metadata')?.deep_unpack() ?? {};
        const title = metadata['xesam:title'] ?? 'Media player';
        const artist = metadata['xesam:artist'];
        return `${title}${artist ? ` · ${Array.isArray(artist) ? artist.join(', ') : artist}` : ''}`;
    }
    get mediaPlaying() { return this._mediaProxy?.get_cached_property('PlaybackStatus')?.deep_unpack() === 'Playing'; }

    _error(error) {
        if (this._disposed) return;
        this._setStatus(error.message.includes('AccessDenied') || error.message.includes('NotAuthorized')
            ? 'Permission denied by the system service.' : `System request failed: ${error.message}`);
    }

    toggleWifi() {
        if (this.wirelessEnabled === null) return this._setStatus('NetworkManager is unavailable.');
        setProperty(Gio.DBus.system, 'org.freedesktop.NetworkManager', '/org/freedesktop/NetworkManager',
            'org.freedesktop.NetworkManager', 'WirelessEnabled', new GLib.Variant('b', !this.wirelessEnabled),
            this._cancellable, error => this._error(error));
    }

    toggleBluetooth() {
        if (!this._adapterPath || this.bluetoothEnabled === null) return this._setStatus('No Bluetooth adapter is available.');
        setProperty(Gio.DBus.system, 'org.bluez', this._adapterPath, 'org.bluez.Adapter1', 'Powered',
            new GLib.Variant('b', !this.bluetoothEnabled), this._cancellable, error => this._error(error));
    }

    choosePowerProfile(value) {
        if (!this.powerProfileOptions.includes(value)) return;
        setProperty(Gio.DBus.system, 'org.freedesktop.UPower.PowerProfiles', '/org/freedesktop/UPower/PowerProfiles',
            'org.freedesktop.UPower.PowerProfiles', 'ActiveProfile', new GLib.Variant('s', value),
            this._cancellable, error => this._error(error));
    }

    toggleAirplane() {
        if (!this.airplaneSupported) return this._setStatus('Airplane mode is not supported by this device.');
        try { this._airplane.airplane_mode = !this._airplane.airplane_mode; }
        catch (error) { this._error(error); }
    }

    toggleMedia() {
        if (!this._mediaProxy) return this._setStatus('No MPRIS media player is available.');
        const proxy = this._mediaProxy;
        proxy.call(this.mediaPlaying ? 'Pause' : 'PlayPause', null,
            Gio.DBusCallFlags.NONE, 2000, this._cancellable, (_proxy, result) => {
                try { proxy.call_finish(result); } catch (error) { this._error(error); }
            });
    }

    mediaStep(method) {
        if (!this._mediaProxy) return;
        const proxy = this._mediaProxy;
        proxy.call(method, null, Gio.DBusCallFlags.NONE, 2000, this._cancellable,
            (_proxy, result) => { try { proxy.call_finish(result); } catch (error) { this._error(error); } });
    }

    get darkMode() { return this.desktop.get_string('color-scheme') === 'prefer-dark'; }
    set darkMode(value) { this.desktop.set_string('color-scheme', value ? 'prefer-dark' : 'default'); }
    get nightLightEnabled() { return this.nightLight.get_boolean('night-light-enabled'); }
    set nightLightEnabled(value) { this.nightLight.set_boolean('night-light-enabled', value); }
    get nightLightSupported() { return Shell51.nightLightSupported(); }
    get doNotDisturb() { return !this.notifications.get_boolean('show-banners'); }
    set doNotDisturb(value) { this.notifications.set_boolean('show-banners', !value); }
    get focusMode() { return this._settings.get_boolean('control-center-focus-mode'); }
    set focusMode(value) {
        if (value === this.focusMode) return;
        this._settings.set_boolean('control-center-focus-mode', value);
    }
    get performanceProfile() { return this._settings.get_string('performance-profile'); }
    get recording() { return this._recorder?.screencast_in_progress ?? false; }
    openRecordingUI() { Shell51.showScreenRecordingUI(); }
    stopRecording() { this._recorder?.stopScreencast?.().catch(error => this._error(error)); }

    get mediaAvailable() { return !!this._mediaProxy; }
}
