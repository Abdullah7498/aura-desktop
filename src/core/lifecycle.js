/** Owns teardown callbacks and runs them once, in reverse registration order. */
export class Lifecycle {
    constructor({onError = error => console.error(error)} = {}) {
        this._cleanups = [];
        this._disposed = false;
        this._onError = onError;
    }

    add(cleanup) {
        if (typeof cleanup !== 'function')
            throw new TypeError('cleanup must be a function');
        if (this._disposed) {
            cleanup();
            return cleanup;
        }
        this._cleanups.push(cleanup);
        return cleanup;
    }

    connect(object, signal, callback) {
        const id = object.connect(signal, (...args) => {
            try { return callback(...args); } catch (error) {
                this._onError(error, {resource: 'signal', signal});
                return undefined;
            }
        });
        this.add(() => {
            if (object.is_finalized?.())
                return;
            try { object.disconnect(id); } catch (_) { /* Already disconnected during actor destruction. */ }
        });
        return id;
    }

    timeout(milliseconds, callback, source) {
        if (!source || typeof source.set_timeout !== 'function' || typeof source.clear_timeout !== 'function')
            throw new TypeError('timeout requires a source with set_timeout and clear_timeout methods');
        let active = true;
        let id;
        const cleanup = () => {
            if (!active)
                return;
            active = false;
            source.clear_timeout(id);
        };
        id = source.set_timeout(() => {
            if (!active)
                return;
            active = false;
            const index = this._cleanups.indexOf(cleanup);
            if (index >= 0)
                this._cleanups.splice(index, 1);
            try { callback(); } catch (error) {
                this._onError(error, {resource: 'timer'});
            }
        }, milliseconds);
        this.add(cleanup);
        return cleanup;
    }

    addActor(parent, actor) {
        parent.add_child(actor);
        this.add(() => actor.get_parent() === parent && parent.remove_child(actor));
        return actor;
    }

    addChrome(layoutManager, actor, options = {}) {
        layoutManager.addChrome(actor, options);
        this.add(() => layoutManager.removeChrome(actor));
        return actor;
    }

    addKeybinding(windowManager, name, settings, flags, modes, callback) {
        const wrapped = (...args) => {
            try { return callback(...args); } catch (error) {
                this._onError(error, {resource: 'keybinding', name});
                return undefined;
            }
        };
        windowManager.addKeybinding(name, settings, flags, modes, wrapped);
        this.add(() => windowManager.removeKeybinding(name));
    }

    dispose() {
        if (this._disposed)
            return;
        this._disposed = true;
        const failures = [];
        for (const cleanup of this._cleanups.reverse()) {
            try { cleanup(); } catch (error) { failures.push(error); }
        }
        this._cleanups.length = 0;
        if (failures.length > 0)
            throw new AggregateError(failures, 'One or more Aura resources failed to clean up');
    }
}
