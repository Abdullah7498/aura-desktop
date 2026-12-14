/** Stable visible Dock state; focus changes and app enumeration order do not affect it. */
export function dockSnapshot(favorites, runningIds) {
    const running = new Set(runningIds.filter(Boolean));
    const favoriteSet = new Set(favorites);
    const ordered = [...new Set([...favorites, ...[...running].sort()])];
    return {ordered, running, layoutSignature: JSON.stringify(ordered.map(id => [id, favoriteSet.has(id)])),
        signature: JSON.stringify(ordered.map(id => [id, running.has(id)]))};
}
