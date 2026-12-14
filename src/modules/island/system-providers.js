import Gio from 'gi://Gio';

/** UPower and BlueZ event adapters. Device names are deliberately not exposed. */
export class SystemActivityProviders {
    constructor(lifecycle, config, emit) {
        this._config = config;
        this._emit = emit;
        this._cancellable = new Gio.Cancellable();
        if (config.islandBatteryEnabled) this._watchBattery(lifecycle);
        if (config.islandBluetoothEnabled) this._watchBluetooth(lifecycle);
        lifecycle.add(() => this._cancellable.cancel());
    }

    _watchBattery(lifecycle) {
        Gio.DBusProxy.new_for_bus(Gio.BusType.SYSTEM, Gio.DBusProxyFlags.NONE,
            null, 'org.freedesktop.UPower', '/org/freedesktop/UPower/devices/DisplayDevice',
            'org.freedesktop.UPower.Device', this._cancellable, (bus, result) => {
                try {
                    const proxy = Gio.DBusProxy.new_for_bus_finish(result);
                    if (this._cancellable.is_cancelled()) return;
                    const update = () => {
                        const get = key => proxy.get_cached_property(key)?.deep_unpack();
                        const percent = Math.round(get('Percentage') ?? 100);
                        const state = get('State');
                        const charging = state === 1 || state === 5;
                        const item = {id: 'battery', provider: 'battery', priority: this._config.islandPriorityBattery,
                            title: charging ? 'Charging' : `Battery ${percent}%`,
                            detail: charging ? `${percent}%` : (percent <= 15 ? 'Low battery' : ''),
                            compact: true, persistent: charging || percent <= 15};
                        this._emit(item.persistent ? 'persistent' : 'temporary', 'battery', item);
                    };
                    const id = proxy.connect('g-properties-changed', update);
                    lifecycle.add(() => { try { proxy.disconnect(id); } catch (_) {} });
                    update();
                } catch (_) { /* UPower may be absent; provider remains inert. */ }
            });
    }

    _watchBluetooth(lifecycle) {
        const bus = Gio.DBus.system;
        const subscribe = (iface, member, path, arg0, callback) => {
            const id = bus.signal_subscribe('org.bluez', iface, member, path, arg0,
                Gio.DBusSignalFlags.NONE, callback);
            lifecycle.add(() => bus.signal_unsubscribe(id));
        };
        subscribe('org.freedesktop.DBus.Properties', 'PropertiesChanged', null,
            'org.bluez.Device1', (_c, _sender, _path, _iface, _member, params) => {
                const [iface, changed] = params.deep_unpack();
                if (iface !== 'org.bluez.Device1' || !Object.hasOwn(changed, 'Connected')) return;
                this._bluetoothConnected = Boolean(changed.Connected);
                this._emit('temporary', 'bluetooth', {id: 'bluetooth', provider: 'bluetooth',
                    priority: this._config.islandPriorityBluetooth,
                    title: this._bluetoothConnected ? 'Bluetooth device connected' : 'Bluetooth device disconnected', compact: true});
            });
        // BlueZ has no single default-device state; events are reported without names.
    }

}
