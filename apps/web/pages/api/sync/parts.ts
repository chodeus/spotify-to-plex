import { generateError } from '@/helpers/errors/generateError';
import { partProblem, sendProblem } from '@/helpers/syncProblem';
import { getLidarrSettings } from '@spotify-to-plex/plex-config/functions/getLidarrSettings';
import { getSlskdSettings } from '@spotify-to-plex/plex-config/functions/getSlskdSettings';
import { readJSON } from '@spotify-to-plex/plex-config/utils/fileUtils';
import type { SyncLogCollection, SyncType, SyncTypeLog, SyncTypeLogCollection } from '@spotify-to-plex/shared-types/common/sync';
import type { LidarrSyncLog } from '@spotify-to-plex/shared-types/lidarr/LidarrSyncLog';
import type { SlskdSyncLog } from '@spotify-to-plex/shared-types/slskd/SlskdSyncLog';
import type { SavedItem } from '@spotify-to-plex/shared-types/spotify/SavedItem';
import type { SpotifyCredentials } from '@spotify-to-plex/shared-types/spotify/SpotifyCredentials';
import { addsRecentlyPlayed } from '@spotify-to-plex/shared-utils/spotify/addsRecentlyPlayed';
import { isSyncRunning } from '@spotify-to-plex/shared-utils/utils/syncLock';
import type { NextApiRequest, NextApiResponse } from 'next';
import { createRouter } from 'next-connect';

/**
 * One part of the sync: whether it is set up, whether the nightly sync includes it, whether it runs now, its last run,
 * and what that left undone although it went to its end.
 */
export type SyncPart = { ready: boolean; auto: boolean; running: boolean; run?: SyncTypeLog; problem?: string };
export type SyncPartsResponse = Record<SyncType, SyncPart>;

const router = createRouter<NextApiRequest, NextApiResponse<SyncPartsResponse>>()
    .get(async (_req, res) => {
        const [lidarr, slskd, accounts] = await Promise.all([getLidarrSettings(), getSlskdSettings(), readJSON<SpotifyCredentials[]>('spotify.json')]);
        const ready: Record<SyncType, boolean> = {
            users: !!accounts?.some(({ user }) => addsRecentlyPlayed(user)),
            albums: true,
            playlists: true,
            lidarr: lidarr.enabled && !!process.env.LIDARR_API_KEY,
            slskd: slskd.enabled && !!process.env.SLSKD_API_KEY,
            mqtt: !!process.env.MQTT_BROKER_URL
        };
        // The lock tells, not the log, where a killed run stays "running". Asked before the log is read: that has the result of a run that ends in between
        const running = Object.fromEntries(Object.keys(ready).map(type => [type, isSyncRunning(type)]));
        const [runs, logs, savedItems, lidarrLog, slskdLog] = await Promise.all([
            readJSON<SyncTypeLogCollection>('sync_type_log.json'),
            readJSON<SyncLogCollection>('sync_log.json'),
            readJSON<SavedItem[]>('spotify_saved_items.json'),
            readJSON<Record<string, LidarrSyncLog>>('lidarr_sync_log.json'),
            readJSON<Record<string, SlskdSyncLog>>('slskd_sync_log.json')
        ]);
        const part = (type: SyncType, problem?: string, auto = true): SyncPart => ({ ready: ready[type], auto, running: !!running[type], run: runs?.[type], problem });
        const itemsPart = (type: 'users' | 'albums' | 'playlists' | 'mqtt') => part(type, partProblem(type, logs, savedItems ?? []));

        res.status(200).json({
            // Also with “Recently played” off a run reads the accounts, and a failure of that stops “Sync now”
            users: { ...itemsPart('users'), ready: ready.users || runs?.users?.status === 'error' },
            albums: itemsPart('albums'),
            playlists: itemsPart('playlists'),
            lidarr: part('lidarr', sendProblem('album', lidarrLog, runs?.lidarr?.start), lidarr.auto_sync),
            slskd: part('slskd', sendProblem('song', slskdLog, runs?.slskd?.start), slskd.auto_sync),
            mqtt: itemsPart('mqtt')
        });
    });

export default router.handler({
    onError: (err: unknown, req: NextApiRequest, res: NextApiResponse) => {
        generateError(req, res, "Sync parts", err);
    }
});
