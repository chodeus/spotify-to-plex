import { generateError } from '@/helpers/errors/generateError';
import { runningParts } from '@/helpers/runningParts';
import { STEP_NAMES } from '@spotify-to-plex/shared-utils/sync/syncProblem';
import { deleteJSON, readJSON } from '@spotify-to-plex/plex-config/utils/fileUtils';
import type { SyncLogCollection, SyncType } from '@spotify-to-plex/shared-types/common/sync';
import type { LidarrSyncLog } from '@spotify-to-plex/shared-types/lidarr/LidarrSyncLog';
import type { SlskdSyncLog } from '@spotify-to-plex/shared-types/slskd/SlskdSyncLog';
import type { NextApiRequest, NextApiResponse } from 'next';
import { createRouter } from 'next-connect';

/** The first lines of a log, and how many it has. */
type First<T> = { rows: T[]; total: number };

export type GetLogsResponse = {
    /** The parts whose items may still be on their way. */
    running: SyncType[];
    items: SyncLogCollection;
    lidarr: First<LidarrSyncLog>;
    slskd: First<SlskdSyncLog>;
};

const LOG_FILES = ['sync_type_log.json', 'sync_log.json', 'lidarr_sync_log.json', 'slskd_sync_log.json'];
const SHOWN = 100;

/** Errors first, since the overview counts them, then the newest. */
async function firstRows<T extends { start: number; status: string }>(fileName: string): Promise<First<T>> {
    const rows = Object.values(await readJSON<Record<string, T>>(fileName) ?? {})
        .sort((a, b) => Number(b.status === 'error') - Number(a.status === 'error') || b.start - a.start);

    return { rows: rows.slice(0, SHOWN), total: rows.length };
}

const router = createRouter<NextApiRequest, NextApiResponse>()
    .get(async (_req, res) => {
        const running = runningParts();
        const [items, lidarr, slskd] = await Promise.all([readJSON<SyncLogCollection>('sync_log.json'), firstRows<LidarrSyncLog>('lidarr_sync_log.json'), firstRows<SlskdSyncLog>('slskd_sync_log.json')]);
        const response: GetLogsResponse = { running, items: { users: [], albums: [], playlists: [], lidarr: [], mqtt: [], slskd: [], ...items }, lidarr, slskd };
        res.status(200).json(response);
    })
    .delete(async (_req, res) => {
        // A run writes its result into the entry that its start made: without that it would read as never run
        const running = runningParts();
        if (running.length > 0)
            return res.status(409).json({ error: `A sync is running (${running.map(type => STEP_NAMES[type]).join(', ')}). Clear the logs when it is done.` });

        await Promise.all(LOG_FILES.map(fileName => deleteJSON(fileName)));
        res.status(200).json({ message: 'Logs cleared' });
    });

export default router.handler({
    onError: (err: unknown, req: NextApiRequest, res: NextApiResponse) => {
        generateError(req, res, "Logs", err);
    }
});
