import axios from 'axios';
import { LIDARR_TIMEOUT_MS } from './utils/lidarrTimeout';

const POLL_MS = 3000;

type LidarrCommand = { id: number; name: string; status: string; body?: { artistIds?: number[] } };

/**
 * Waits for the refreshes Lidarr has queued or running now, until the deadline at most. An add queues one before it is answered.
 * A refresh loads a new album's releases, and saves each of the artist's albums as it was when it began: a pin made meanwhile is lost.
 */
export async function waitForRefreshes(lidarrUrl: string, apiKey: string, deadline: number) {
    let waiting: number[] | undefined;

    while (Date.now() < deadline) {
        // A list that cannot be read says nothing, so it does not end the wait
        const refreshing = await getRefreshes(lidarrUrl, apiKey).catch(() => undefined);
        if (refreshing)
            waiting = waiting?.filter(id => refreshing.includes(id)) ?? refreshing;

        if (waiting?.length === 0)
            return;

        await new Promise(resolve => { setTimeout(resolve, POLL_MS) });
    }
}

async function getRefreshes(lidarrUrl: string, apiKey: string) {
    const baseUrl = lidarrUrl.endsWith('/') ? lidarrUrl.slice(0, -1) : lidarrUrl;
    const { data } = await axios.get<LidarrCommand[]>(`${baseUrl}/api/v1/command`, { headers: { 'X-Api-Key': apiKey }, timeout: LIDARR_TIMEOUT_MS });

    // No artist named means the whole library, which takes hours
    return data
        .filter(({ name, status, body }) => /^(Bulk)?Refresh(Artist|Album)$/.test(name) && /^(queued|started)$/.test(status) && body?.artistIds?.length !== 0)
        .map(({ id }) => id);
}
