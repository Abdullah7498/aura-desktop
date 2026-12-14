import {Lifecycle} from './lifecycle.js';
import {reportAuraError} from './errors.js';

/** Starts independent modules in isolated scopes and keeps failures local. */
export class ModuleManager {
    constructor(parentLifecycle, onError = reportAuraError) {
        this._parentLifecycle = parentLifecycle;
        this._onError = onError;
        this._factories = new Map();
        this._active = new Map();
        this._parentLifecycle.add(() => this.disable());
    }

    register(name, factory) {
        if (this._factories.has(name))
            throw new Error(`Aura module already registered: ${name}`);
        if (typeof factory !== 'function')
            throw new TypeError('Aura module factory must be a function');
        this._factories.set(name, factory);
    }

    startAll() {
        for (const name of this._factories.keys())
            this.enable(name);
    }

    enable(name) {
        if (this._active.has(name))
            return true;
        const factory = this._factories.get(name);
        if (!factory)
            throw new Error(`Unknown Aura module: ${name}`);
        const scope = new Lifecycle({onError: error => this._onError(error, {module: name, phase: 'callback'})});
        try {
            const instance = factory(scope);
            if (instance && typeof instance.disable === 'function')
                scope.add(() => instance.disable());
            this._active.set(name, scope);
            return true;
        } catch (error) {
            try { scope.dispose(); } catch (cleanupError) {
                this._onError(cleanupError, {module: name, phase: 'failed-start-cleanup'});
            }
            this._onError(error, {module: name, phase: 'enable'});
            return false;
        }
    }

    disable(name) {
        if (name !== undefined) {
            const scope = this._active.get(name);
            if (!scope)
                return;
            this._active.delete(name);
            try { scope.dispose(); } catch (error) {
                this._onError(error, {module: name, phase: 'disable'});
            }
            return;
        }
        for (const moduleName of [...this._active.keys()].reverse())
            this.disable(moduleName);
    }

    get activeModules() {
        return [...this._active.keys()];
    }
}
