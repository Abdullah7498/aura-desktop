import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import {AuraRuntime} from './src/core/runtime.js';

export default class AuraDesktopExtension extends Extension {
    enable() {
        this._runtime = new AuraRuntime(this);
        this._runtime.enable();
    }

    disable() {
        this._runtime?.disable();
        this._runtime = null;
    }
}
