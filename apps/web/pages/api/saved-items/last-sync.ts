import { generateError } from '@/helpers/errors/generateError';
import type { LastSync } from '@/helpers/playlistCard';
import { readJSON } from '@spotify-to-plex/plex-config/utils/fileUtils';
import type { SyncCounts, SyncLogCollection } from '@spotify-to-plex/shared-types/common/sync';
import type { NextApiRequest, NextApiResponse } from 'next';
import { createRouter } from 'next-connect';

type SyncStates = Record<string, SyncCounts & { synced_at: number }>;

/** The last sync of each saved item, by its id; one absent here has no sync on record. */
export type LastSyncs = Record<string, LastSync>;

const countsOf = ({ first_tracks, songs, found }: SyncCounts): SyncCounts => ({ first_tracks, songs, found });

const router = createRouter<NextApiRequest, NextApiResponse<LastSyncs>>()
    .get(async (_req, res) => {
        const [playlists, albums, logs] = await Promise.all([
            readJSON<SyncStates>('playlists_sync_state.json'),
            readJSON<SyncStates>('albums_sync_state.json'),
            readJSON<SyncLogCollection>('sync_log.json')
        ]);

        const lastSyncs: LastSyncs = {};

        for (const [id, state] of Object.entries({ ...albums, ...playlists }))
            lastSyncs[id] = { synced_at: state.synced_at, ...countsOf(state) };

        // The log is written after each item, the state only at the end of the whole job. An entry's error stands until the item syncs again
        for (const log of [...logs?.albums ?? [], ...logs?.playlists ?? []]) {
            const { id, error, start, end } = log;
            if (error)
                lastSyncs[id] = { ...lastSyncs[id], error, failed_at: end ?? start };
            else if (end && end > (lastSyncs[id]?.synced_at ?? 0))
                lastSyncs[id] = { synced_at: end, ...countsOf(log) };
        }

        res.status(200).json(lastSyncs);
    });

export default router.handler({
    onError: (err: unknown, req: NextApiRequest, res: NextApiResponse) => {
        generateError(req, res, "Last sync", err);
    }
});
