import type { SyncLog, SyncLogCollection, SyncType, SyncTypeLogCollection } from '@spotify-to-plex/shared-types/common/sync';
import type { SavedItem } from '@spotify-to-plex/shared-types/spotify/SavedItem';

export const STEP_NAMES: Record<SyncType, string> = { users: 'Spotify accounts', albums: 'Albums', playlists: 'Playlists', lidarr: 'Lidarr', slskd: 'SLSKD', mqtt: 'Home Assistant' };

// These write a new result in every run; the others leave an old error behind once they are switched off
const ALWAYS_RUN = new Set<SyncType>(['users', 'albums', 'playlists']);

/** The top bar's words for what the last sync left undone; undefined when there is nothing to say. */
export function syncProblem(runs: SyncTypeLogCollection | null, logs: SyncLogCollection | null, savedItems: SavedItem[]) {
    const lastStart = runs?.playlists?.start ?? 0;
    const [step, ...others] = Object.values(runs ?? {}).flatMap(run => run?.status === 'error' && (ALWAYS_RUN.has(run.type) || run.start >= lastStart) ? [STEP_NAMES[run.type]] : []);
    if (step)
        return others.length === 0 ? `Sync failed: ${step}` : `Sync failed: ${step} and ${others.length} more`;

    // The log keeps an item that was removed or taken off automatic sync since
    const enrolled = new Set(savedItems.filter(item => item.sync).map(item => item.id));
    const failed = (kind: string, entries: SyncLog[] = []) => {
        const count = entries.filter(log => log.error && enrolled.has(log.id)).length;

        return count === 0 ? [] : [`${count} ${kind}${count === 1 ? '' : 's'}`];
    };
    const items = [...failed('playlist', logs?.playlists), ...failed('album', logs?.albums)];

    return items.length === 0 ? undefined : `${items.join(' and ')} did not sync`;
}
