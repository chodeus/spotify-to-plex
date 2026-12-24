import type { SyncLog, SyncLogCollection, SyncTypeLogCollection } from '@spotify-to-plex/shared-types/common/sync';
import type { SavedItem } from '@spotify-to-plex/shared-types/spotify/SavedItem';

/** The top bar's words for what the last sync left undone; undefined when there is nothing to say. */
export function syncProblem(runs: SyncTypeLogCollection | null, logs: SyncLogCollection | null, savedItems: SavedItem[]) {
    // An error from before the last playlist sync is old news: that step may be switched off by now
    const lastStart = runs?.playlists?.start ?? 0;
    if (Object.values(runs ?? {}).some(run => run?.status === 'error' && run.start >= lastStart))
        return 'Part of the last sync failed';

    // The log keeps an item that was removed or taken off automatic sync since
    const enrolled = new Set(savedItems.filter(item => item.sync).map(item => item.id));
    const failed = (kind: string, entries: SyncLog[] = []) => {
        const count = entries.filter(log => log.error && enrolled.has(log.id)).length;

        return count === 0 ? [] : [`${count} ${kind}${count === 1 ? '' : 's'}`];
    };
    const items = [...failed('playlist', logs?.playlists), ...failed('album', logs?.albums)];

    return items.length === 0 ? undefined : `${items.join(' and ')} did not sync`;
}
