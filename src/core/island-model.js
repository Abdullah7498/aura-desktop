/** Small event-driven state model shared by Aura Island providers and view. */
export class IslandActivityModel {
    constructor(onChanged = () => {}) {
        this._activities = new Map();
        this._onChanged = onChanged;
        this._sequence = 0;
    }

    upsert(activity) {
        if (!activity || typeof activity.id !== 'string' || !activity.id ||
            typeof activity.title !== 'string' || !activity.title)
            throw new TypeError('Island activities require an id and title');
        const previous = this._activities.get(activity.id);
        const normalized = {
            ...activity,
            title: activity.title.slice(0, 100),
            detail: typeof activity.detail === 'string' ? activity.detail.slice(0, 180) : '',
            priority: Number.isInteger(activity.priority) ? Math.max(0, Math.min(100, activity.priority)) : 0,
            compact: activity.compact !== false,
            persistent: activity.persistent === true,
            sequence: previous?.sequence ?? this._sequence++,
        };
        this._activities.set(activity.id, normalized);
        this._onChanged();
        return normalized;
    }

    remove(id) {
        if (!this._activities.delete(id))
            return false;
        this._onChanged();
        return true;
    }

    clear() {
        if (this._activities.size === 0)
            return;
        this._activities.clear();
        this._onChanged();
    }

    get(id) {
        return this._activities.get(id) ?? null;
    }

    get activities() {
        return [...this._activities.values()].sort((a, b) =>
            b.priority - a.priority || a.sequence - b.sequence);
    }

    get compactActivity() {
        return this.activities.find(activity => activity.compact) ?? null;
    }

    get size() {
        return this._activities.size;
    }
}
