import type { SyncLogCollection, SyncType, SyncTypeLogCollection } from '@spotify-to-plex/shared-types/common/sync';
import type { LidarrSyncLog } from '@spotify-to-plex/shared-types/lidarr/LidarrSyncLog';
import type { SlskdSyncLog } from '@spotify-to-plex/shared-types/slskd/SlskdSyncLog';
import type { SavedItem } from '@spotify-to-plex/shared-types/spotify/SavedItem';

export const STEP_NAMES: Record<SyncType, string> = { users: 'Spotify accounts', albums: 'Albums', playlists: 'Playlists', lidarr: 'Lidarr', slskd: 'SLSKD', mqtt: 'Home Assistant' };

// A run of these always replaces or drops their old error; the others keep one once they are switched off
const ALWAYS_RUN = new Set<SyncType>(['users', 'albums', 'playlists']);

const counted = (count: number, name: string) => `${count} ${name}${count === 1 ? '' : 's'}`;

/** The items whose last sync failed. */
export function failedItems(type: SyncType, logs: SyncLogCollection | null, savedItems: SavedItem[]) {
    const failed = logs?.[type]?.filter(log => log.error) ?? [];
    if (type !== 'playlists' && type !== 'albums')
        return failed;

    // The log keeps an item that was removed or taken off automatic sync since
    const enrolled = new Set(savedItems.filter(item => item.sync).map(item => item.id));

    return failed.filter(log => enrolled.has(log.id));
}

const PART_ITEMS = { albums: 'album', playlists: 'playlist', mqtt: 'item' };

/** What a run of a part left undone although it went to its end; undefined when nothing. */
export function partProblem(type: Exclude<SyncType, 'lidarr' | 'slskd'>, logs: SyncLogCollection | null, savedItems: SavedItem[]) {
    const failed = failedItems(type, logs, savedItems);
    if (type === 'users')
        return failed.map(({ title, error }) => `${title}: ${error}`).join(' ') || undefined;

    return failed.length === 0 ? undefined : `${counted(failed.length, PART_ITEMS[type])} did not sync.`;
}

/** What the run that started then could not send. Lidarr and SLSKD each have a log of their own. */
export function failedSends<T extends LidarrSyncLog | SlskdSyncLog>(log: Record<string, T> | null, start = 0) {
    // A run with nothing to send leaves the log of the run before
    return Object.values(log ?? {}).filter(entry => entry.status === 'error' && entry.start >= start);
}

export function notSent(count: number, name: 'album' | 'song') {
    return count === 0 ? undefined : `${counted(count, name)} could not be sent.`;
}

/** The top bar's words for what the last sync left undone; undefined when there is nothing to say. */
export function syncProblem(runs: SyncTypeLogCollection | null, logs: SyncLogCollection | null, savedItems: SavedItem[]) {
    const lastStart = runs?.playlists?.start ?? 0;
    const [step, ...others] = Object.values(runs ?? {}).flatMap(run => run?.status === 'error' && (ALWAYS_RUN.has(run.type) || run.start >= lastStart) ? [STEP_NAMES[run.type]] : []);
    if (step)
        return others.length === 0 ? `Sync failed: ${step}` : `Sync failed: ${step} and ${others.length} more`;

    const items = (['playlists', 'albums'] as const).flatMap(type => {
        const { length } = failedItems(type, logs, savedItems);

        return length === 0 ? [] : [counted(length, PART_ITEMS[type])];
    });

    return items.length === 0 ? undefined : `${items.join(' and ')} did not sync`;
}
