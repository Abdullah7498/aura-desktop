import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';
import Pango from 'gi://Pango';
import {Lifecycle} from '../core/lifecycle.js';
import {evaluateExpression, validateCommandDocument} from '../core/command-model.js';
import {applyStudioValues, parseProfilesJson} from '../core/studio.js';
import {findSpacesProfile, validateSpacesDocument} from '../core/spaces-model.js';
import * as Shell51 from '../compat/shell51.js';

const THEMES = Object.freeze({signature: 'Aura Signature', glass: 'Aura Glass', mono: 'Aura Mono',
    frost: 'Aura Frost', developer: 'Aura Developer', zen: 'Aura Zen', fluent: 'Aura Fluent'});
const SETTINGS = Object.freeze([
    ['wifi', 'Wi-Fi settings', 'wifi'], ['network', 'Network settings', 'network'],
    ['bluetooth', 'Bluetooth settings', 'bluetooth'], ['display', 'Display settings', 'display'],
    ['sound', 'Sound settings', 'sound'], ['keyboard', 'Keyboard settings', 'keyboard'],
    ['mouse', 'Mouse and touchpad settings', 'mouse'], ['power', 'Power settings', 'power'],
    ['privacy', 'Privacy settings', 'privacy'], ['background', 'Background settings', 'background'],
    ['appearance', 'Appearance settings', 'appearance'], ['multitasking', 'Multitasking settings', 'multitasking'],
]);

/** Floating, keyboard-first palette. Search is local and on demand; no history is retained. */
export class AuraCommand {
    constructor(lifecycle, theme, config, settings, focusTimer) {
        this._lifecycle = lifecycle; this._theme = theme; this._config = config; this._settings = settings;
        this._focusTimer = focusTimer;
        this._results = []; this._selected = 0; this._generation = 0; this._searchCancellable = null;
        this._resultLifecycle = null;
        this._root = new St.BoxLayout({vertical: true, reactive: true, can_focus: true,
            style_class: 'aura-command', visible: false, width: config.commandWidth,
            x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER});
        this._header = new St.BoxLayout({style_class: 'aura-command-header', x_expand: true});
        this._entry = new St.Entry({hint_text: 'Search apps, settings, files, windows, or enter a command…',
            accessible_name: 'Aura Command search', can_focus: true, x_expand: true,
            style_class: 'aura-command-entry'});
        this._header.add_child(new St.Icon({icon_name: 'system-search-symbolic', icon_size: 20}));
        this._header.add_child(this._entry);
        this._resultsBox = new St.BoxLayout({vertical: true, style_class: 'aura-command-results'});
        this._root.add_child(this._header); this._root.add_child(this._resultsBox);
        lifecycle.add(() => theme.reset(this._root));
        theme.styleCommand(this._root, config);
        Shell51.addChrome(lifecycle, this._root);
        this._position();
        Shell51.connectMonitorChanges(lifecycle, () => this._position());
        Shell51.addKeybinding(lifecycle, settings, 'toggle-command', () => this._toggle());
        lifecycle.connect(this._entry.clutter_text, 'text-changed', () => this._search(this._entry.get_text()));
        lifecycle.connect(this._entry.clutter_text, 'key-press-event', (_text, event) => this._onKey(event));
        lifecycle.connect(this._root, 'button-press-event', () => Clutter.EVENT_PROPAGATE);
        lifecycle.add(() => this._cancelSearch());
        lifecycle.add(() => this._resultLifecycle?.dispose());
        this._renderMessage('Type to search. Try “= 12 * 8”, “theme glass”, “workspace next”, or “focus 25”.');
    }

    _position() {
        const monitor = Shell51.primaryMonitor();
        if (monitor) this._root.set_position(Math.round(monitor.x + (monitor.width - this._config.commandWidth) / 2),
            Math.round(monitor.y + Math.max(52, monitor.height * 0.2)));
    }

    _toggle() { this._root.visible ? this._hide() : this._show(); }

    _show() {
        this._root.show();
        const duration = this._config.commandAnimations ? this._theme.animationDuration('popover') : 0;
        this._root.remove_all_transitions();
        if (duration) {
            this._root.opacity = 0; this._root.scale_x = 0.98; this._root.scale_y = 0.98;
            this._root.ease({opacity: 255, scale_x: 1, scale_y: 1, duration,
                mode: Clutter.AnimationMode.EASE_OUT_QUAD});
        } else { this._root.opacity = 255; this._root.scale_x = this._root.scale_y = 1; }
        this._entry.grab_key_focus();
        this._entry.set_text('');
        this._renderMessage('Type to search. Try “= 12 * 8”, “theme glass”, “workspace next”, or “focus 25”.');
    }

    _hide() {
        this._cancelSearch();
        const duration = this._config.commandAnimations ? this._theme.animationDuration('popover') : 0;
        this._root.remove_all_transitions();
        if (duration) this._root.ease({opacity: 0, scale_x: 0.98, scale_y: 0.98, duration,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD, onComplete: () => this._root.hide()});
        else this._root.hide();
    }

    _onKey(event) {
        const key = event.get_key_symbol();
        if (key === Clutter.KEY_Escape) { this._hide(); return Clutter.EVENT_STOP; }
        if (key === Clutter.KEY_Down || key === Clutter.KEY_Up) {
            if (this._results.length) {
                this._selected = (this._selected + (key === Clutter.KEY_Down ? 1 : -1) + this._results.length) % this._results.length;
                this._renderResults();
            }
            return Clutter.EVENT_STOP;
        }
        if (key === Clutter.KEY_Return || key === Clutter.KEY_KP_Enter) {
            this._results[this._selected]?.activate();
            return Clutter.EVENT_STOP;
        }
        return Clutter.EVENT_PROPAGATE;
    }

    _cancelSearch() {
        this._generation++;
        this._searchCancellable?.cancel(); this._searchCancellable = null;
    }

    async _search(raw) {
        this._cancelSearch();
        const generation = this._generation;
        const query = raw.trim();
        this._results = []; this._selected = 0;
        if (!query) { this._renderMessage('Type to search. Try “= 12 * 8”, “theme glass”, “workspace next”, or “focus 25”.'); return; }
        const lower = query.toLocaleLowerCase();
        if (lower.startsWith('=') || lower.startsWith('calc ')) {
            const expression = query.startsWith('=') ? query.slice(1).trim() : query.slice(5).trim();
            try {
                const value = evaluateExpression(expression);
                this._add('Calculator', `${expression} = ${value}`, 'accessories-calculator-symbolic', () => this._copy(value));
            } catch (error) {
                this._renderMessage(error.message);
                return;
            }
        } else {
            this._searchThemes(lower);
            this._searchProfiles(lower);
            this._searchSettings(lower);
            this._searchWindows(lower);
            this._searchWorkspace(lower);
            this._searchWindowActions(lower);
            this._searchFocus(lower);
            if (this._settings.get_boolean('spaces-enabled')) this._searchSpaces(lower);
            this._searchApps(query);
            this._searchUserActions(lower);
            if (lower.startsWith('file ') && this._config.commandFileSearch)
                await this._searchFiles(query.slice(5).trim(), generation);
        }
        if (generation === this._generation && this._results.length === 0)
            this._renderMessage(lower.startsWith('file ') && !this._config.commandFileSearch ?
                'File search is off. Enable GNOME provider search in Aura Studio → Command.' : 'No results.');
        else if (generation === this._generation) {
            this._results = this._results.slice(0, 18);
            this._renderResults();
        }
    }

    _add(category, title, icon, activate, subtitle = '') {
        this._results.push({category, title, subtitle, icon, activate});
    }

    _searchApps(query) {
        const groups = Shell51.searchApplications(query);
        const ids = [...new Set(groups.flat())].slice(0, 7);
        for (const id of ids) {
            const app = Shell51.appSystem().lookup_app(id);
            if (!app || !app.get_app_info()?.should_show()) continue;
            this._add('Applications', app.get_name(), 'application-x-executable-symbolic', () => {
                app.activate(); this._hide();
            }, app.get_id());
        }
    }

    _searchSettings(query) {
        for (const [term, title, panel] of SETTINGS) {
            if (term.includes(query) || query.includes(term))
                this._add('System Settings', title, 'preferences-system-symbolic', () => {
                    Shell51.openSettingsPanel(panel); this._hide();
                }, 'Open GNOME Settings');
        }
    }

    _searchThemes(query) {
        for (const [id, title] of Object.entries(THEMES)) {
            if (id.includes(query) || title.toLocaleLowerCase().includes(query))
                this._add('Aura Themes', title, 'applications-graphics-symbolic', () => {
                    this._settings.delay();
                    this._settings.set_string('theme-json', '');
                    this._settings.set_string('theme-preset', id);
                    this._settings.apply(); this._hide();
                }, `Switch to Aura ${id}`);
        }
    }

    _searchProfiles(query) {
        if (!query.startsWith('profile ')) return;
        const parsed = parseProfilesJson(this._settings.get_string('profiles-json'));
        if (!parsed.valid) return;
        const name = query.slice(8).trim();
        for (const profile of parsed.value.profiles.filter(item => item.name.toLocaleLowerCase().includes(name)))
            this._add('Desktop Profiles', profile.name, 'user-bookmarks-symbolic', () => {
                this._applyValues(profile.values); this._hide();
            }, 'Restore saved Aura settings');
    }

    _applyValues(values) {
        applyStudioValues(this._settings, values);
    }

    _searchWindows(query) {
        if (!query.startsWith('window ')) return;
        const term = query.slice(7).trim();
        for (const window of Shell51.runningWindows().filter(item => item.get_title().toLocaleLowerCase().includes(term)).slice(0, 8))
            this._add('Windows', window.get_title(), 'focus-windows-symbolic', () => {
                Shell51.activateWindow(window); this._hide();
            }, window.get_wm_class() ?? '');
    }

    _searchWorkspace(query) {
        const match = query.match(/^workspace\s+(next|previous|\d+)$/);
        if (!match) return;
        const state = Shell51.workspaceState();
        const index = match[1] === 'next' ? Math.min(state.count - 1, state.index) :
            match[1] === 'previous' ? Math.max(0, state.index - 2) : Number(match[1]) - 1;
        if (Number.isInteger(index) && index >= 0 && index < state.count)
            this._add('Workspaces', `Switch to workspace ${index + 1}`, 'workspace-switcher-symbolic', () => {
                Shell51.activateWorkspace(index); this._hide();
            });
    }

    _searchWindowActions(query) {
        const actions = {minimize: 'minimize', maximize: 'maximize', restore: 'unmaximize', close: 'close'};
        const match = query.match(/^(?:window\s+)?(minimize|maximize|restore|close)$/);
        if (!match) return;
        const label = match[1];
        const window = Shell51.focusedWindow();
        if (window) this._add('Window Actions', `${label[0].toUpperCase()}${label.slice(1)} current window`, 'focus-windows-symbolic', () => {
            Shell51.setWindowAction(window, actions[label]); this._hide();
        });
    }

    _searchFocus(query) {
        const match = query.match(/^focus\s+(\d{1,3}|stop)$/);
        if (!match) return;
        if (match[1] === 'stop') {
            this._add('Focus Timer', 'Stop focus timer', 'alarm-symbolic', () => {
                this._focusTimer.stop(); this._hide();
            });
            return;
        }
        const minutes = Number(match[1]);
        if (minutes < 1 || minutes > 180) return;
        this._add('Focus Timer', `Start ${minutes}-minute focus timer`, 'alarm-symbolic', () => {
            this._focusTimer.start(minutes); this._hide();
        }, 'Temporarily enables Aura Focus Mode');
        if (this._focusTimer.remaining > 0)
            this._add('Focus Timer', `Focus timer: ${this._remainingFocus()}`, 'alarm-symbolic', () => this._hide());
    }

    _searchSpaces(query) {
        const document = this._settings.get_string('spaces-profiles');
        if (query.startsWith('space ')) {
            const name = query.slice(6).trim();
            const profile = findSpacesProfile(document, name);
            if (profile) this._add('Aura Spaces', `Apply ${profile.name} workspace profile`, 'view-grid-symbolic', () => {
                this._settings.set_string('spaces-active-profile', profile.name); this._hide();
            }, `${profile.workspaces.length} workspace labels · ${profile.rules.length} placement rules`);
        }
        if (query.startsWith('group ')) {
            const parsed = validateSpacesDocument(document);
            if (!parsed.valid) return;
            const profile = parsed.value.profiles.find(item => item.name === this._settings.get_string('spaces-active-profile'));
            const name = query.slice(6).trim();
            for (const group of profile?.groups.filter(item => item.name.toLocaleLowerCase().includes(name)) ?? [])
                this._add('Application Groups', group.name, 'view-app-grid-symbolic', () => {
                    for (const id of group.apps) {
                        const app = Shell51.appSystem().lookup_app(id);
                        if (app?.get_app_info()?.should_show()) app.activate();
                    }
                    this._hide();
                }, `${group.apps.length} configured applications`);
        }
    }

    _remainingFocus() {
        const seconds = this._focusTimer.remaining;
        return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    }

    _searchUserActions(query) {
        const parsed = validateCommandDocument(this._settings.get_string('command-documents'));
        if (!parsed.valid) return;
        for (const command of parsed.value.commands.filter(item => item.authorized && item.name.toLocaleLowerCase().includes(query))) {
            this._add('Authorized Commands', command.name, 'system-run-symbolic', () => {
                const app = Shell51.appSystem().lookup_app(command.desktopId);
                if (app?.get_app_info()?.should_show()) { app.activate(); this._hide(); }
            }, `Launch ${command.desktopId}`);
        }
        for (const project of parsed.value.projects.filter(item => item.name.toLocaleLowerCase().includes(query)))
            this._add('Projects', project.name, 'folder-symbolic', () => {
                Shell51.openUri(Gio.File.new_for_path(project.path).get_uri());
                this._hide();
            }, project.path);
    }

    async _searchFiles(query, generation) {
        if (!query || generation !== this._generation) return;
        this._searchCancellable = new Gio.Cancellable();
        try {
            const terms = query.split(/\s+/).filter(Boolean);
            const found = await Shell51.searchSystemProviders(terms, this._searchCancellable);
            if (generation !== this._generation) return;
            for (const {provider, meta} of found.slice(0, 8))
                this._add('GNOME Search Providers', meta.name ?? meta.id, 'system-search-symbolic', () => {
                    provider.activateResult(meta.id, terms); this._hide();
                }, provider.appInfo?.get_name?.() ?? 'System provider');
        } catch (_) {
            if (generation === this._generation) this._add('Files', 'GNOME file search is unavailable', 'dialog-warning-symbolic', () => {}, 'Check configured GNOME search providers');
        }
    }

    _copy(value) {
        const clipboard = St.Clipboard.get_default();
        clipboard.set_text(St.ClipboardType.CLIPBOARD, String(value));
        this._hide();
    }

    _renderMessage(message) {
        this._resultLifecycle?.dispose(); this._resultLifecycle = null;
        this._results = [];
        this._resultsBox.destroy_all_children();
        this._resultsBox.add_child(new St.Label({text: message, style_class: 'aura-command-empty',
            x_expand: true, y_align: Clutter.ActorAlign.CENTER}));
    }

    _renderResults() {
        this._resultLifecycle?.dispose();
        this._resultLifecycle = new Lifecycle();
        this._resultsBox.destroy_all_children();
        if (this._results.length === 0) return;
        let category = '';
        this._results.forEach((result, index) => {
            if (result.category !== category) {
                category = result.category;
                this._resultsBox.add_child(new St.Label({text: category.toLocaleUpperCase(), style_class: 'aura-command-category'}));
            }
            const row = new St.Button({reactive: true, can_focus: true, x_expand: true,
                style_class: `aura-command-result${index === this._selected ? ' selected' : ''}`,
                accessible_name: `${result.category}: ${result.title}${result.subtitle ? `, ${result.subtitle}` : ''}`});
            const contents = new St.BoxLayout({x_expand: true, style_class: 'aura-command-result-content'});
            contents.add_child(new St.Icon({icon_name: result.icon, icon_size: 18}));
            const text = new St.BoxLayout({vertical: true, x_expand: true});
            const title = new St.Label({text: result.title, x_expand: true});
            title.clutter_text.ellipsize = Pango.EllipsizeMode.END;
            title.clutter_text.single_line_mode = true;
            text.add_child(title);
            if (result.subtitle) {
                const subtitle = new St.Label({text: result.subtitle, style_class: 'dim-label', x_expand: true});
                subtitle.clutter_text.ellipsize = Pango.EllipsizeMode.END;
                subtitle.clutter_text.single_line_mode = true;
                text.add_child(subtitle);
            }
            contents.add_child(text); row.set_child(contents);
            this._resultLifecycle.connect(row, 'clicked', () => result.activate());
            this._resultsBox.add_child(row);
        });
        this._root.width = this._config.commandWidth;
    }
}
