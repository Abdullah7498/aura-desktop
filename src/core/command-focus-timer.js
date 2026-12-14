import GLib from 'gi://GLib';
import {Lifecycle} from './lifecycle.js';

/** One-shot Focus timer owned by AuraRuntime, independent of palette visibility or enablement. */
export class CommandFocusTimer {
    constructor(settings) {
        this._settings = settings;
        this._lifecycle = new Lifecycle();
        this._source = 0;
        this._deadline = '';
        this._lifecycle.connect(settings, 'changed::command-focus-deadline', () => this._sync());
        this._lifecycle.connect(settings, 'changed::control-center-focus-mode', () => this._sync());
        this._sync();
    }

    start(minutes) {
        if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180)
            throw new RangeError('Focus timer must be from 1 to 180 minutes');
        const deadline = String(Date.now() + minutes * 60 * 1000);
        this._settings.delay();
        try {
            this._settings.set_string('command-focus-deadline', deadline);
            this._settings.set_boolean('control-center-focus-mode', true);
            this._settings.apply();
        } catch (error) {
            this._settings.revert();
            throw error;
        }
        this._sync();
    }

    stop() {
        this._settings.delay();
        try {
            this._settings.set_string('command-focus-deadline', '');
            this._settings.set_boolean('control-center-focus-mode', false);
            this._settings.apply();
        } catch (error) {
            this._settings.revert();
            throw error;
        }
        this._sync();
    }

    get remaining() {
        const deadline = Number(this._settings.get_string('command-focus-deadline'));
        if (!Number.isSafeInteger(deadline) || deadline <= Date.now()) return 0;
        return Math.ceil((deadline - Date.now()) / 1000);
    }

    _sync() {
        const raw = this._settings.get_string('command-focus-deadline');
        const deadline = Number(raw);
        if (!raw || !Number.isSafeInteger(deadline) || deadline <= Date.now() ||
            !this._settings.get_boolean('control-center-focus-mode')) {
            this._cancel();
            if (raw && (!Number.isSafeInteger(deadline) || deadline <= Date.now() ||
                !this._settings.get_boolean('control-center-focus-mode'))) {
                this._settings.delay();
                this._settings.set_string('command-focus-deadline', '');
                if (Number.isSafeInteger(deadline) && deadline <= Date.now())
                    this._settings.set_boolean('control-center-focus-mode', false);
                this._settings.apply();
            }
            return;
        }
        if (raw === this._deadline && this._source) return;
        this._cancel();
        this._deadline = raw;
        const seconds = Math.max(1, Math.ceil((deadline - Date.now()) / 1000));
        this._source = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, seconds, () => {
            this._source = 0;
            this._deadline = '';
            this.stop();
            return GLib.SOURCE_REMOVE;
        });
    }

    _cancel() {
        if (this._source) GLib.source_remove(this._source);
        this._source = 0;
        this._deadline = '';
    }

    dispose() {
        this._cancel();
        this._lifecycle.dispose();
    }
}
