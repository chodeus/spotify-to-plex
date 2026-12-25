import { DefaultResponseValidator, type SpotifyApi } from '@spotify/web-api-ts-sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getSpotifyData } from './getSpotifyData';
import { RateLimitExceededError } from './RateLimitExceededError';

const track = (index: number) => ({
    id: `track-${index}`,
    name: `Track ${index}`,
    artists: [{ name: 'Artist' }],
    duration_ms: 1000
});

// Spotify's album answer holds the first 50 tracks; the rest come from the album tracks endpoint
function albumApi(total: number, failAt?: number, emptyAt?: number) {
    const all = Array.from({ length: total }, (_v, i) => track(i));
    const tracks = vi.fn(async (_id: string, _market: unknown, limit: number, offset: number) => {
        if (offset === failAt)
            throw new Error('502 Bad Gateway');

        return { items: offset === emptyAt ? [] : all.slice(offset, offset + limit), total };
    });
    const api = {
        albums: {
            get: async () => ({
                id: 'album',
                name: 'Album',
                images: [],
                artists: [{ name: 'Artist' }],
                tracks: { items: all.slice(0, 50), total }
            }),
            tracks
        }
    } as unknown as SpotifyApi;

    return { api, tracks };
}

// The SDK's own validator makes the error, so a change to its wording fails here
async function refusingApi(status: number) {
    const error = await new DefaultResponseValidator().validateResponse(new Response('', { status }))
        .then(() => new Error(`the SDK accepted a ${status}`), (refused: unknown) => refused);

    return { albums: { get: vi.fn(() => Promise.reject(error)) } } as unknown as SpotifyApi;
}

describe('getSpotifyData album', () => {
    it('loads every track of an album longer than 50', async () => {
        const { api, tracks } = albumApi(120);

        const album = await getSpotifyData(api, 'spotify:album:album');

        expect(album?.tracks).toHaveLength(120);
        expect(album?.tracks.at(-1)?.id).toBe('track-119');
        expect(tracks.mock.calls.map(call => call[3])).toEqual([50, 100]);
    });

    it('makes no extra request for an album of 50 or fewer', async () => {
        const { api, tracks } = albumApi(12);

        const album = await getSpotifyData(api, 'spotify:album:album');

        expect(album?.tracks).toHaveLength(12);
        expect(tracks).not.toHaveBeenCalled();
    });

    // Syncing part of the album would shrink its Plex playlist
    it('fails the album rather than returning part of it', async () => {
        const { api } = albumApi(120, 100);

        await expect(getSpotifyData(api, 'spotify:album:album')).rejects.toThrow('Spotify did not return this album. 502 Bad Gateway');
    });

    it('fails the album when a page comes back empty short of the total', async () => {
        const { api } = albumApi(120, undefined, 100);

        await expect(getSpotifyData(api, 'spotify:album:album')).rejects.toThrow('Spotify returned 100 of 120 tracks for album album');
    });

    it('says that an album Spotify does not have may have been removed', async () => {
        await expect(getSpotifyData(await refusingApi(404), 'spotify:album:album')).rejects.toThrow('Spotify has no album at this link. It may have been removed.');
    });

    it('says that Spotify is limiting requests, asking it once when rate-limit checks are on', async () => {
        const api = await refusingApi(429);

        await expect(getSpotifyData(api, 'spotify:album:album')).rejects.toThrow(RateLimitExceededError);
        expect(api.albums.get).toHaveBeenCalledTimes(1);
    });

    describe('when the caller skips rate-limit checks', () => {
        beforeEach(() => {
            vi.useFakeTimers();
            vi.spyOn(console, 'log').mockImplementation(() => { /* expected */ });
        });
        afterEach(() => {
            vi.useRealTimers();
            vi.restoreAllMocks();
        });

        it('says so when Spotify still limits after three tries', async () => {
            const api = await refusingApi(429);

            const refused = expect(getSpotifyData(api, 'spotify:album:album', false, true)).rejects.toThrow(RateLimitExceededError);
            await vi.runAllTimersAsync();
            await refused;

            expect(api.albums.get).toHaveBeenCalledTimes(3);
        });

        it('waits out a short rate limit', async () => {
            const { api } = albumApi(12);
            const limited = await refusingApi(429);
            const get = vi.fn(api.albums.get).mockImplementationOnce(limited.albums.get);

            const loading = getSpotifyData({ ...api, albums: { ...api.albums, get } } as unknown as SpotifyApi, 'spotify:album:album', false, true);
            await vi.runAllTimersAsync();
            const album = await loading;

            expect(album?.tracks).toHaveLength(12);
            expect(get).toHaveBeenCalledTimes(2);
        });
    });
});
