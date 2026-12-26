import type { SyncPart } from '@/pages/api/sync/parts';
import type { SyncCounts, SyncType } from '@spotify-to-plex/shared-types/common/sync';
import type { SavedItem } from '@spotify-to-plex/shared-types/spotify/SavedItem';
import { cardStatus, type CardStatus, type LastSync, songsFound, when } from './playlistCard';

/** The parts of the sync in the page's order: what each does, and what it needs before it can run. */
export const SYNC_PARTS: { type: SyncType; about: string; needs?: string }[] = [
    { type: 'playlists', about: 'From Spotify, ListenBrainz and Apple Music.' },
    { type: 'albums', about: 'From Spotify.' },
    { type: 'users', about: 'Adds what you played lately.', needs: 'Turn on “Recently played” for an account under Sources.' },
    { type: 'lidarr', about: 'Missing albums to Lidarr.', needs: 'Turn on Lidarr in Settings, and set LIDARR_API_KEY.' },
    { type: 'slskd', about: 'Missing tracks to SLSKD.', needs: 'Turn on SLSKD in Settings, and set SLSKD_API_KEY.' },
    { type: 'mqtt', about: 'Plex data over MQTT, every hour.', needs: 'Set MQTT_BROKER_URL.' }
];

/** What a part does, and what to know before it runs. */
export function partAbout({ about, needs = '' }: (typeof SYNC_PARTS)[number], { ready, auto }: SyncPart) {
    if (!ready)
        return `${about} ${needs}`;

    return auto ? about : `${about} Only when you press Run: its automatic sync is off in Settings.`;
}

const capitalised = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

/** How a part's last run went, or that it runs now. The detail is what went wrong. */
export function partStatus({ ready, running, run, problem }: SyncPart, now: Date): CardStatus {
    if (running) {
        const progress = run?.status === 'running' ? run.progress : undefined;

        return { kind: 'running', text: progress ? `Running, ${progress.current} of ${progress.total}` : 'Running' };
    }

    if (!ready)
        return { kind: 'off', text: 'Not set up' };

    if (!run)
        return { kind: 'off', text: 'Never run' };

    // Its log says "running", but nothing runs: it was stopped, by a restart say
    if (run.status === 'running')
        return { kind: 'warning', text: 'Did not finish' };

    const time = when(run.end ?? run.start, now);

    if (run.status === 'error')
        return { kind: 'error', text: `Failed ${time}`, detail: run.error };

    return problem ? { kind: 'error', text: capitalised(time), detail: problem } : { kind: 'ok', text: capitalised(time) };
}

/** What a completed sync has to say: how many songs it found, and whether its source listed only the first tracks. */
export function syncNote(counts: SyncCounts) {
    const cut = counts.first_tracks ? `First ${counts.first_tracks} tracks only. Apple's public page does not list the rest.` : undefined;

    return [cut, songsFound(counts)].filter(Boolean).join(' ') || undefined;
}

/** The last sync of each item, the failed ones first, then the newest. */
export function latestResults(items: SavedItem[], lastSyncs: Record<string, LastSync>, now: Date) {
    return items
        .flatMap(item => {
            const last = lastSyncs[item.id] ?? {};
            const { kind } = cardStatus(item, last, now);
            const time = kind === 'error' ? last.failed_at : last.synced_at;
            if (kind === 'off' || !time)
                return [];

            const [day = '', clock] = when(time, now).split(', ');

            return [{ item, kind, note: kind === 'error' ? last.error : syncNote(last), time, when: day === 'today' ? clock : capitalised(day) }];
        })
        .sort((a, b) => Number(b.kind === 'error') - Number(a.kind === 'error') || b.time - a.time);
}
