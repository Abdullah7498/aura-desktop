import * as Shell51 from '../../compat/shell51.js';

function percent(value) {
    return Math.max(0, Math.min(100, Math.round(value * 100)));
}

/** Event adapters for Shell's existing audio, brightness, recorder and notification objects. */
export class ShellActivityProviders {
    constructor(lifecycle, config, onTemporary, onPersistent, onRemove) {
        this._lifecycle = lifecycle;
        this._config = config;
        this._onTemporary = onTemporary;
        this._onPersistent = onPersistent;
        this._onRemove = onRemove;
        this._sourceConnections = new Map();
        if (config.islandVolumeEnabled)
            this._watchVolume();
        if (config.islandBrightnessEnabled)
            this._watchBrightness();
        if (config.islandRecordingEnabled)
            this._watchRecording();
        if (config.islandNotificationsEnabled)
            this._watchNotifications();
    }

    _watchVolume() {
        let control;
        try { control = Shell51.volumeMixerControl(); } catch (_) { return; }
        let sink = null;
        let sinkSignals = [];
        let previous = null;
        const detach = () => {
            for (const id of sinkSignals) {
                try { sink.disconnect(id); } catch (_) { /* Stream replaced. */ }
            }
            sinkSignals = [];
            sink = null;
        };
        const refresh = () => {
            detach();
            sink = control.get_default_sink();
            if (!sink)
                return;
            const read = () => {
                const muted = sink.is_muted;
                const level = muted ? 0 : percent(sink.volume / Math.max(1, control.get_vol_max_norm()));
                const state = `${muted}:${level}`;
                if (previous !== null && previous !== state) {
                    this._onTemporary('volume', {id: 'volume', provider: 'volume',
                        priority: this._config.islandPriorityVolume, title: muted ? 'Volume muted' : `Volume ${level}%`,
                        compact: true});
                }
                previous = state;
            };
            sinkSignals = [sink.connect('notify::volume', read), sink.connect('notify::is-muted', read)];
            read();
        };
        this._lifecycle.connect(control, 'default-sink-changed', refresh);
        this._lifecycle.connect(control, 'state-changed', refresh);
        this._lifecycle.add(detach);
        refresh();
    }

    _watchBrightness() {
        let manager;
        try { manager = Shell51.brightnessManager(); } catch (_) { return; }
        let scale = null;
        let signal = 0;
        let previous = null;
        const detach = () => {
            if (scale && signal) {
                try { scale.disconnect(signal); } catch (_) { /* Scale replaced. */ }
            }
            scale = null;
            signal = 0;
        };
        const attach = () => {
            detach();
            scale = manager.globalScale;
            if (!scale)
                return;
            signal = scale.connect('notify::value', () => {
                const level = percent(scale.value);
                if (previous !== null && previous !== level)
                    this._onTemporary('brightness', {id: 'brightness', provider: 'brightness',
                        priority: this._config.islandPriorityBrightness, title: `Brightness ${level}%`, compact: true});
                previous = level;
            });
            previous = percent(scale.value);
        };
        this._lifecycle.connect(manager, 'changed', attach);
        this._lifecycle.add(detach);
        attach();
    }

    _watchRecording() {
        const recorder = Shell51.screenRecordingUI();
        if (!recorder)
            return;
        const update = () => {
            if (recorder.screencast_in_progress) {
                this._onPersistent({id: 'recording', provider: 'recording',
                    priority: this._config.islandPriorityRecording, title: 'Screen recording',
                    detail: 'Recording is active', compact: true, persistent: true});
            } else {
                this._onRemove('recording');
            }
        };
        this._lifecycle.connect(recorder, 'notify::screencast-in-progress', update);
        update();
    }

    _watchNotifications() {
        const tray = Shell51.messageTray();
        const shield = Shell51.screenShield();
        const removeSource = source => {
            const signal = this._sourceConnections.get(source);
            if (!signal)
                return;
            try { source.disconnect(signal); } catch (_) { /* Source already destroyed. */ }
            this._sourceConnections.delete(source);
        };
        const attachSource = source => {
            if (this._sourceConnections.has(source))
                return;
            const signal = source.connect('notification-added', () => {
                if (Shell51.isScreenLocked())
                    return;
                // Do not inspect notification title, body, actions, or app metadata.
                this._onTemporary('notification', {id: 'notification', provider: 'notifications',
                    priority: this._config.islandPriorityNotifications, title: 'New notification', compact: true});
            });
            this._sourceConnections.set(source, signal);
        };
        for (const source of tray.getSources())
            attachSource(source);
        this._lifecycle.connect(tray, 'source-added', (_tray, source) => attachSource(source));
        this._lifecycle.connect(tray, 'source-removed', (_tray, source) => removeSource(source));
        if (shield) {
            this._lifecycle.connect(shield, 'locked-changed', () => {
                if (Shell51.isScreenLocked())
                    this._onRemove('notification');
            });
        }
        this._lifecycle.add(() => {
            for (const source of this._sourceConnections.keys())
                removeSource(source);
        });
    }
}
