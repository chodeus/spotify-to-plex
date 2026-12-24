import type { SyncLog, SyncTypeLogCollection } from '@spotify-to-plex/shared-types/common/sync';
import type { SavedItem } from '@spotify-to-plex/shared-types/spotify/SavedItem';

/** The top bar's words for what the last sync left undone; undefined when there is nothing to say. */
export function syncProblem(runs: SyncTypeLogCollection | null, logs: SyncLog[], savedItems: SavedItem[]) {
    // "Sync now" does users and albums first: one that fails there stops it before the playlists
    const lastStart = runs?.playlists?.start ?? 0;
    if ([runs?.users, runs?.albums, runs?.playlists].some(run => run?.status === 'error' && run.start >= lastStart))
        return 'The last sync failed';

    // The log keeps a playlist that was removed or taken off automatic sync since
    const enrolled = new Set(savedItems.filter(item => item.sync).map(item => item.id));
    const failed = logs.filter(log => log.error && enrolled.has(log.id)).length;

    if (failed === 0)
        return undefined;

    return `${failed} ${failed === 1 ? 'playlist' : 'playlists'} did not sync`;
}
