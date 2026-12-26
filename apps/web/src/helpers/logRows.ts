import type { SyncPart } from '@/pages/api/sync/parts';
import type { SyncLog, SyncType } from '@spotify-to-plex/shared-types/common/sync';
import type { LidarrSyncLog } from '@spotify-to-plex/shared-types/lidarr/LidarrSyncLog';
import type { SlskdSyncLog } from '@spotify-to-plex/shared-types/slskd/SlskdSyncLog';
import { harmonyImportUrl } from '@spotify-to-plex/shared-utils/musicbrainz/importLinks';
import type { CardStatus } from './playlistCard';
import { partStatus, syncNote } from './syncParts';
import { STEP_NAMES } from '@spotify-to-plex/shared-utils/sync/syncProblem';

/** One line of a log: its result in a word, and what there is to say about it. */
export type LogRowData = { id: string; title: string; kind: CardStatus['kind']; word: string; start?: number; end?: number; note?: string; harmony?: string };

const WORDS: Record<CardStatus['kind'], string> = { ok: 'Success', error: 'Error', warning: 'Did not finish', running: 'Running', off: 'Never run' };

/** "8m 3s", "41s" */
export function duration(ms: number) {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    if (minutes === 0)
        return `${seconds}s`;

    return minutes < 60 ? `${minutes}m ${seconds % 60}s` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/** The last run of a part of the sync, also of one that is switched off now. */
export function partRow(type: SyncType, part: SyncPart, now: Date): LogRowData {
    const { run } = part;
    const { kind, detail } = partStatus({ ...part, ready: true }, now);

    return { id: type, title: STEP_NAMES[type], start: run?.start, end: run?.end, kind, word: WORDS[kind], note: detail };
}

/** The last sync of one playlist, album or account. */
export function itemRow(log: SyncLog, running: boolean): LogRowData {
    const { id, title, start, end, error, first_tracks } = log;
    const row = { id, title, start, end };
    if (error)
        return { ...row, kind: 'error', word: WORDS.error, note: error };

    if (!end) {
        const kind = running ? 'running' : 'warning';

        return { ...row, kind, word: WORDS[kind] };
    }

    if (first_tracks)
        return { ...row, kind: 'warning', word: `First ${first_tracks}`, note: syncNote(log) };

    return { ...row, kind: 'ok', word: WORDS.ok, note: syncNote(log) };
}

const RESULTS: Record<SlskdSyncLog['status'], Pick<LogRowData, 'kind' | 'word'>> = {
    success: { kind: 'ok', word: WORDS.ok },
    queued: { kind: 'ok', word: 'Queued' },
    downloading: { kind: 'ok', word: 'Downloading' },
    not_found: { kind: 'warning', word: 'Not found' },
    error: { kind: 'error', word: WORDS.error }
};

/** An album that was sent to Lidarr, or could not be. */
export function lidarrRow({ id, artist_name, album_name, start, end, status, error, musicbrainz_album_id, spotify_album_id }: LidarrSyncLog): LogRowData {
    // Without a MusicBrainz album it was not found there; with one, only Lidarr lacks it
    const harmony = status === 'not_found' && !musicbrainz_album_id ? harmonyImportUrl(spotify_album_id) : undefined;

    return { ...RESULTS[status], id, title: `${artist_name} - ${album_name}`, start, end, note: status === 'success' ? undefined : error, harmony };
}

/** A song that was asked of SLSKD. */
export function slskdRow({ id, artist_name, track_name, start, end, status, error }: SlskdSyncLog): LogRowData {
    return { ...RESULTS[status], id, title: `${artist_name} - ${track_name}`, start, end, note: error };
}
