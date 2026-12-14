import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const PLAYER_IFACE = 'org.mpris.MediaPlayer2.Player';

/** Tracks MPRIS owners and property signals without periodic queries. */
export class MprisProvider {
    constructor(lifecycle, config, emit) {
        this._config = config;
        this._emit = emit;
        this._cancellable = new Gio.Cancellable();
        this._players = new Map();
        this._pending = new Map();
        this._closed = false;
        const signal = Gio.DBus.session.signal_subscribe(
            'org.freedesktop.DBus', 'org.freedesktop.DBus', 'NameOwnerChanged',
            '/org/freedesktop/DBus', null, Gio.DBusSignalFlags.NONE,
            (_c, _sender, _path, _iface, _member, params) => {
                const [name, _oldOwner, newOwner] = params.deep_unpack();
                if (!name.startsWith('org.mpris.MediaPlayer2.')) return;
                if (newOwner) { this._remove(name); this._add(name); } else this._remove(name);
            });
        lifecycle.add(() => Gio.DBus.session.signal_unsubscribe(signal));
        Gio.DBus.session.call('org.freedesktop.DBus', '/org/freedesktop/DBus',
            'org.freedesktop.DBus', 'ListNames', null, new GLib.VariantType('(as)'),
            Gio.DBusCallFlags.NONE, -1, this._cancellable, (bus, result) => {
                try {
                    for (const name of bus.call_finish(result).deep_unpack()[0])
                        if (name.startsWith('org.mpris.MediaPlayer2.')) this._add(name);
                } catch (_) { /* Session bus shutdown or cancellation. */ }
            });
        lifecycle.add(() => {
            this._closed = true;
            this._cancellable.cancel();
            for (const {proxy, id} of this._players.values()) {
                try { proxy.disconnect(id); } catch (_) { /* Proxy already disposed. */ }
            }
            this._players.clear();
            this._pending.clear();
        });
    }

    _add(name) {
        if (this._players.has(name) || this._pending.has(name)) return;
        const request = {};
        this._pending.set(name, request);
        Gio.DBusProxy.new_for_bus(Gio.BusType.SESSION, Gio.DBusProxyFlags.NONE,
            null, name, '/org/mpris/MediaPlayer2', PLAYER_IFACE,
            this._cancellable, (bus, result) => {
                try {
                    const proxy = Gio.DBusProxy.new_for_bus_finish(result);
                    if (this._closed || this._cancellable.is_cancelled() || this._pending.get(name) !== request) return;
                    this._pending.delete(name);
                    const id = proxy.connect('g-properties-changed', () => this._update(name, proxy));
                    this._players.set(name, {proxy, id});
                    this._update(name, proxy);
                } catch (_) { if (this._pending.get(name) === request) this._pending.delete(name); }
            });
    }

    _remove(name) {
        this._pending.delete(name);
        const entry = this._players.get(name);
        if (!entry) return;
        try { entry.proxy.disconnect(entry.id); } catch (_) { /* Proxy disposed. */ }
        this._players.delete(name);
        if (this._players.size === 0) this._emit('remove', 'mpris');
        else this._update([...this._players.keys()][0], this._players.get([...this._players.keys()][0]).proxy);
    }

    _update(name, proxy) {
        const metadata = proxy.get_cached_property('Metadata')?.deep_unpack() ?? {};
        const textValue = value => Array.isArray(value) ? value.join(', ') : String(value ?? '');
        const title = textValue(metadata['xesam:title']) || 'Now playing';
        const artist = textValue(metadata['xesam:artist']);
        const status = proxy.get_cached_property('PlaybackStatus')?.deep_unpack() ?? 'Paused';
        this._emit(status === 'Playing' ? 'persistent' : 'temporary', 'mpris', {
            id: 'mpris', provider: 'mpris', priority: this._config.islandPriorityMpris,
            title, detail: artist, compact: true, persistent: status === 'Playing',
            media: {status, previous: () => this._call(name, 'Previous'),
                toggle: () => this._call(name, status === 'Playing' ? 'Pause' : 'PlayPause'),
                next: () => this._call(name, 'Next')},
        });
    }

    _call(name, method) {
        Gio.DBus.session.call(name, '/org/mpris/MediaPlayer2', PLAYER_IFACE, method,
            null, null, Gio.DBusCallFlags.NONE, 2000, this._cancellable, (bus, result) => {
                try { bus.call_finish(result); } catch (_) { /* Player disappeared or request was cancelled. */ }
            });
    }
}
