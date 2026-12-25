import { generateError } from '@/helpers/errors/generateError';
import { syncProblem } from '@spotify-to-plex/shared-utils/sync/syncProblem';
import { readJSON } from '@spotify-to-plex/plex-config/utils/fileUtils';
import type { SyncLogCollection, SyncTypeLogCollection } from '@spotify-to-plex/shared-types/common/sync';
import type { SavedItem } from '@spotify-to-plex/shared-types/spotify/SavedItem';
import type { NextApiRequest, NextApiResponse } from 'next';
import { createRouter } from 'next-connect';

const router = createRouter<NextApiRequest, NextApiResponse<{ problem?: string }>>()
    .get(async (_req, res) => {
        const [runs, logs, savedItems] = await Promise.all([
            readJSON<SyncTypeLogCollection>('sync_type_log.json'),
            readJSON<SyncLogCollection>('sync_log.json'),
            readJSON<SavedItem[]>('spotify_saved_items.json')
        ]);

        res.status(200).json({ problem: syncProblem(runs, logs, savedItems ?? []) });
    });

export default router.handler({
    onError: (err: unknown, req: NextApiRequest, res: NextApiResponse) => {
        generateError(req, res, "Sync status", err);
    }
});
