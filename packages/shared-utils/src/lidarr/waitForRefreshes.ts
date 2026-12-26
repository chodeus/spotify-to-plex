import axios from 'axios';
import type { LidarrAlbum } from './getLidarrAlbum';
import { LIDARR_TIMEOUT_MS } from './utils/lidarrTimeout';

const POLL_MS = 3000;

type LidarrCommand = { id: number; name: string; status: string; body?: { artistIds?: number[]; albumId?: number } };

/** Waits until Lidarr's refreshes of a single artist or album, as an add queues, have ended or the deadline is reached: one still running undoes a pin. */
export async function waitForRefreshes(lidarrUrl: string, apiKey: string, deadline: number) {
    let waiting: number[] | undefined;

    while (Date.now() < deadline) {
        // A list that cannot be read says nothing, so it does not end the wait
        const refreshing = await getRefreshes(lidarrUrl, apiKey).catch(() => null);
        if (refreshing)
            waiting = waiting?.filter(id => refreshing.some(command => command.id === id)) ?? refreshing.map(({ id }) => id);

        if (waiting?.length === 0)
            return;

        await new Promise(resolve => { setTimeout(resolve, POLL_MS) });
    }
}

/** Whether a refresh of the album or its artist runs now: at its end it saves the album as it was at its start. No when Lidarr cannot say. */
export async function isRefreshing(lidarrUrl: string, apiKey: string, album: LidarrAlbum) {
    const refreshes = await getRefreshes(lidarrUrl, apiKey).catch(() => []);

    return refreshes.some(({ status, body }) => status === 'started' && (body?.albumId === album.id || body?.artistIds?.[0] === album.artistId));
}

async function getRefreshes(lidarrUrl: string, apiKey: string) {
    const baseUrl = lidarrUrl.endsWith('/') ? lidarrUrl.slice(0, -1) : lidarrUrl;
    const { data } = await axios.get<LidarrCommand[]>(`${baseUrl}/api/v1/command`, { headers: { 'X-Api-Key': apiKey }, timeout: LIDARR_TIMEOUT_MS });

    // One naming no artist (the scheduled one) or many ("Update All") is not an add's, and can take hours
    return data
        .filter(({ name, body }) => name === 'RefreshAlbum' || (name === 'RefreshArtist' && body?.artistIds?.length === 1))
        .filter(({ status }) => status === 'queued' || status === 'started');
}
