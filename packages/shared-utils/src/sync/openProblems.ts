import type { SyncLogCollection, SyncType, SyncTypeLogCollection } from '@spotify-to-plex/shared-types/common/sync';
import type { LidarrSyncLog } from '@spotify-to-plex/shared-types/lidarr/LidarrSyncLog';
import type { SlskdSyncLog } from '@spotify-to-plex/shared-types/slskd/SlskdSyncLog';
import type { SavedItem } from '@spotify-to-plex/shared-types/spotify/SavedItem';
import { failedItems, failedSends, notSent, STEP_NAMES } from './syncProblem';

/** key: the part it is of, then what is the same each night for as long as the problem lasts. */
export type Problem = { key: string; name: string; reason: string; unsent?: 'album' | 'song' };

type Logs = {
    runs: SyncTypeLogCollection | null
    items: SyncLogCollection | null
    savedItems: SavedItem[]
    lidarr: Record<string, LidarrSyncLog> | null
    slskd: Record<string, SlskdSyncLog> | null
};

// The rest of an error is advice and what a tool answered
const firstSentence = (error: string) => /^.*?[!.?](?=\s|$)/s.exec(error)?.[0] ?? error;

/** Everything that the last run of each part left undone. */
export function openProblems({ runs, items, savedItems, lidarr, slskd }: Logs): Problem[] {
    const failed = (type: SyncType) => failedItems(type, items, savedItems).map(({ id, title, error = '' }) => ({ key: `${type}:${id}`, name: title, reason: firstSentence(error) }));
    // By the reason too: a playlist that could not be added must not hide that the account stopped working. Not by how many: that changes each night
    const accounts = failed('users').map(problem => ({ ...problem, key: `${problem.key}:${problem.reason.replace(/^\d+ /, '')}` }));
    // The error of a failed run of the accounts is their own errors in one line
    const failedRuns = Object.values(runs ?? {}).filter(run => run?.status === 'error' && (run.type !== 'users' || accounts.length === 0));

    return [
        ...failedRuns.map(({ type, error = 'The run failed.' }) => ({ key: `${type}:run`, name: STEP_NAMES[type], reason: firstSentence(error) })),
        ...accounts,
        ...failed('playlists'),
        ...failed('albums'),
        ...failedSends(lidarr, runs?.lidarr?.start).map(album => ({ key: `lidarr:${album.artist_name}|${album.album_name}|${album.spotify_album_id ?? ''}`, name: STEP_NAMES.lidarr, reason: album.error ?? '', unsent: 'album' as const })),
        ...failedSends(slskd, runs?.slskd?.start).map(song => ({ key: `slskd:${song.artist_name}|${song.track_name}`, name: STEP_NAMES.slskd, reason: song.error ?? '', unsent: 'song' as const }))
    ];
}

/** One line for each problem, but what could not be sent is one count for Lidarr and one for SLSKD. */
export function problemLines(problems: Problem[]) {
    const counts = ([['lidarr', 'album'], ['slskd', 'song']] as const).flatMap(([type, item]) => {
        const reason = notSent(problems.filter(({ unsent }) => unsent === item).length, item);

        return reason ? [{ name: STEP_NAMES[type], reason }] : [];
    });

    return [...problems.filter(({ unsent }) => !unsent), ...counts];
}
