import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { SpotifyApi } from '@spotify/web-api-ts-sdk';
import axios, { AxiosError, type AxiosResponse } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/helpers/errors/generateError', async () => import('../../../web/src/helpers/errors/generateError'));
// The real one starts writing its default files and does not wait for them, so they land after the test's folder is gone
vi.mock('@spotify-to-plex/music-search/functions/getMusicSearchConfig', () => ({ getMusicSearchConfig: async () => ({}) }));
vi.mock('@/helpers/plex/playlistWriteError', async () => import('../../../web/src/helpers/plex/playlistWriteError'));
vi.mock('@/helpers/itemSettings', async () => import('../../../web/src/helpers/itemSettings'));
const { getSpotifyData } = vi.hoisted(() => {
    // Read when the handler loads
    process.env.ENCRYPTION_KEY = '0'.repeat(64);

    return { getSpotifyData: vi.fn() };
});
vi.mock('@spotify-to-plex/shared-utils/spotify/getSpotifyData', () => ({ getSpotifyData }));

const SAVED = { type: 'spotify-playlist', id: 'p1', title: 'Mix', uri: 'spotify:playlist:p1', image: '', plex_target: 'collection' };
const LB = '7f3d1c2a-9b4e-4c1d-8a6f-2e5b9c0d4a71';
const COVER_RELEASE = '386221ed-e25e-41cc-9e22-b9f7cac1626c';
// A one-track playlist as api.listenbrainz.org answers it; its metadata request then finds no release of the track's own
const roadMix = { data: { playlist: { creator: 'listener', title: 'Road Mix', track: [{
    title: 'Can You Feel My Heart', creator: 'Bring Me the Horizon', identifier: ['https://musicbrainz.org/recording/863dd3b3-c525-427c-a0fb-faa75b1dde37'],
    extension: { 'https://musicbrainz.org/doc/jspf#track': { additional_metadata: { caa_id: 12_345, caa_release_mbid: COVER_RELEASE } } }
}] } } };
const ROAD_MIX = { type: 'spotify-playlist', uri: `listenbrainz:playlist:${LB}`, id: LB, title: 'Road Mix', image: `https://coverartarchive.org/release/${COVER_RELEASE}/12345-500.jpg` };
const APPLE = 'pl.u-AbCd3fGh1Jk';
// A one-track playlist's page as music.apple.com serves it, cut to the fields the reader takes; the listener's name is made up
const dinnerMix = { data: `<!DOCTYPE html><html><body><script type="application/json" id="serialized-server-data">${JSON.stringify({ data: [{ data: { sections: [
    { itemKind: 'containerDetailHeaderLockup', items: [{ title: 'Dinner Mix', subtitleLinks: [{ title: 'listener' }], artwork: null, trackCount: 1 }] },
    { itemKind: 'trackLockup', items: [{ title: 'Housewife', artistName: 'Tate McRae', duration: 208_810, contentDescriptor: { kind: 'song', identifiers: { storeAdamID: '6822497774' } }, artwork: { dictionary: { url: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/6822497774.jpg/{w}x{h}bb.{f}' } } }] }
] } }] })}</script></body></html>` };
const DINNER_MIX = { type: 'spotify-playlist', uri: `applemusic:playlist:us:${APPLE}`, id: APPLE, title: 'Dinner Mix', image: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/6822497774.jpg/500x500bb.jpg' };

let dir: string;
let listenBrainz: ReturnType<typeof vi.spyOn<typeof axios, 'get'>>;
let metadata: ReturnType<typeof vi.spyOn<typeof axios, 'post'>>;
const write = (name: string, data: unknown) => { writeFileSync(join(dir, name), JSON.stringify(data)) };
const read = (name: string) => JSON.parse(readFileSync(join(dir, name), 'utf8'));
const spotifyCredentials = (value: string) => {
    vi.stubEnv('SPOTIFY_API_CLIENT_ID', value);
    vi.stubEnv('SPOTIFY_API_CLIENT_SECRET', value);
};

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'saved-items-'));
    process.env.STORAGE_DIR = dir;
    write('spotify_saved_items.json', [SAVED]);
    getSpotifyData.mockReset();
    listenBrainz = vi.spyOn(axios, 'get').mockRejectedValue(new Error('no answer set for this request'));
    metadata = vi.spyOn(axios, 'post').mockRejectedValue(new Error('no answer set for this request'));
});
afterEach(() => {
    listenBrainz.mockRestore();
    metadata.mockRestore();
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
});

async function call(method: 'PUT' | 'POST', body: unknown) {
    const { default: handler } = await import('../../../web/pages/api/saved-items/index');
    let status = 200; let json: unknown;
    const res = { status(n: number) { status = n;

        return res }, json(b: unknown) { json = b;

        return res }, setHeader() { return res }, end() { return res } };
    await handler({ method, url: '/api/saved-items', headers: {}, query: {}, body } as never, res as never);

    return { status, json };
}
const put = (body: unknown) => call('PUT', body);

describe('PUT /api/saved-items automatic sync', () => {
    const saved = () => read('spotify_saved_items.json').map(({ sync, sync_interval: days }: { sync?: boolean; sync_interval?: string }) => [sync, days]);

    it('gives an item without an interval the default one as its sync is turned on, and leaves the others theirs', async () => {
        write('spotify_saved_items.json', [SAVED, { ...SAVED, id: 'p2', sync_interval: '7' }, { ...SAVED, id: 'p3' }, { ...SAVED, id: 'p4', sync: true }]);

        await put({ ids: ['p1', 'p2', 'p4'], sync: true });

        // p4 was in sync already, in every run
        expect(saved()).toEqual([[true, '2'], [true, '7'], [undefined, undefined], [true, undefined]]);
    });

    it('saves the interval sent with it, and none when the sync is turned off', async () => {
        write('spotify_saved_items.json', [SAVED, { ...SAVED, id: 'p2' }]);

        await put({ ids: ['p1'], sync: true, sync_interval: '14' });
        await put({ ids: ['p2'], sync: false });

        expect(saved()).toEqual([[true, '14'], [false, undefined]]);
    });

    it('refuses an interval that is no number of days, and saves nothing', async () => {
        expect(await put({ ids: ['p1'], sync: true, sync_interval: '-1' })).toEqual({ status: 400, json: { error: 'Enter a whole number of days, 0 or more' } });
        expect(saved()).toEqual([[undefined, undefined]]);
    });
});

describe('PUT /api/saved-items plex_target', () => {
    it('saves a valid choice on a playlist', async () => {
        const { status } = await put({ ids: ['p1'], plex_target: 'both' });

        expect(status).toBe(200);
        expect(read('spotify_saved_items.json')[0].plex_target).toBe('both');
    });

    it('refuses a value it does not know and saves nothing', async () => {
        const { status, json } = await put({ ids: ['p1'], plex_target: 'Collection', label: 'x' });

        expect({ status, json }).toEqual({ status: 400, json: { error: 'plex_target must be one of: playlist, collection, both' } });
        expect(read('spotify_saved_items.json')[0]).toMatchObject({ plex_target: 'collection' });
        expect(read('spotify_saved_items.json')[0].label).toBeUndefined();
    });

    it('refuses it for an album and saves nothing', async () => {
        write('spotify_saved_items.json', [{ type: 'spotify-album', id: 'a1', title: 'Album', uri: 'spotify:album:a1', image: '' }]);

        const { status, json } = await put({ ids: ['a1'], plex_target: 'collection' });

        expect({ status, json }).toEqual({ status: 400, json: { error: 'plex_target applies to playlists only' } });
        expect(read('spotify_saved_items.json')[0].plex_target).toBeUndefined();
    });
});

describe('/api/saved-items title', () => {
    it.each(['', '   '])('refuses a blank title (%j) and saves nothing', async title => {
        const { status, json } = await put({ ids: ['p1'], title, label: 'x' });

        expect({ status, json }).toEqual({ status: 400, json: { error: 'The title cannot be blank' } });
        expect(read('spotify_saved_items.json')[0]).toMatchObject({ title: 'Mix' });
        expect(read('spotify_saved_items.json')[0].label).toBeUndefined();
    });

    it('names liked songs "Liked Songs" when the label is blank', async () => {
        vi.stubEnv('SPOTIFY_API_CLIENT_ID', 'client');
        vi.stubEnv('SPOTIFY_API_CLIENT_SECRET', 'secret');
        write('spotify.json', [{ user: { id: 'u1', name: 'Faye' } }]);

        const { status } = await call('POST', { search: 'faye:liked', label: '  ' });

        expect(status).toBe(200);
        expect(read('spotify_saved_items.json').find((item: { id: string }) => item.id === 'liked-u1')?.title).toBe('Liked Songs');
    });
});

describe('POST /api/saved-items liked songs', () => {
    it.each([
        ['faye:liked:songs', 'Invalid format. Expected: {username}:liked'],
        ['faye:likedsongs', 'Invalid format. Expected: {username}:liked'],
        [':liked', 'Username cannot be empty. Expected: {username}:liked'],
        ['finn:liked', 'Username "finn" not found. Available usernames: Faye, Gus']
    ])('refuses %s and saves nothing', async (search, error) => {
        write('spotify_saved_items.json', [SAVED]);
        write('spotify.json', [{ user: { id: 'u1', name: 'Faye' } }, { user: { id: 'u2', name: 'Gus' } }]);

        expect(await call('POST', { search })).toEqual({ status: 400, json: { error } });
        expect(read('spotify_saved_items.json')).toEqual([SAVED]);
    });

    it('asks for a connected account when there is none', async () => {
        expect(await call('POST', { search: 'faye:liked' })).toEqual({ status: 400, json: { error: 'No Spotify users are currently connected. Please connect a Spotify account first.' } });
    });

    it('saves them with the user, the group and the sync they were added with', async () => {
        write('spotify_saved_items.json', []);
        write('spotify.json', [{ user: { id: 'u1', name: 'Faye' } }]);

        await call('POST', { search: 'FAYE:liked', user_id: 'u1', label: 'Mine', sync: true });

        expect(read('spotify_saved_items.json')).toEqual([{ type: 'spotify-playlist', uri: 'spotify:liked:u1', id: 'liked-u1', title: 'Mine', image: '', user: 'u1', label: 'Mine', sync: true, sync_interval: '2' }]);
    });
});

describe('POST /api/saved-items search', () => {
    it.each(['', '   '])('refuses a blank search (%j) and saves nothing', async search => {
        const { status, json } = await call('POST', { search });

        expect({ status, json }).toEqual({ status: 400, json: { error: 'Search query missing' } });
        expect(read('spotify_saved_items.json')).toHaveLength(1);
    });

    it('looks up a pasted URI without the spaces around it', async () => {
        vi.stubEnv('SPOTIFY_API_CLIENT_ID', 'client');
        vi.stubEnv('SPOTIFY_API_CLIENT_SECRET', 'secret');
        getSpotifyData.mockResolvedValueOnce({ type: 'spotify-playlist', id: 'p2', title: 'New', image: '' });

        const { status } = await call('POST', { search: ' spotify:playlist:p2 ' });

        expect(status).toBe(200);
        expect(getSpotifyData.mock.calls[0]?.[1]).toBe('spotify:playlist:p2');
        expect(read('spotify_saved_items.json').find((item: { id: string }) => item.id === 'p2')?.uri).toBe('spotify:playlist:p2');
    });

    it('tells a Plex ID without Plex set up that Plex is not configured, with no Spotify credentials needed', async () => {
        vi.stubEnv('SPOTIFY_API_CLIENT_ID', '');
        vi.stubEnv('SPOTIFY_API_CLIENT_SECRET', '');

        const { status, json } = await call('POST', { search: '/library/metadata/12345' });

        expect({ status, json }).toEqual({ status: 400, json: { error: 'Plex not configured' } });
        expect(read('spotify_saved_items.json')).toHaveLength(1);
    });
});

describe('POST /api/saved-items link', () => {
    const NO_LINK_READ = 'No playlist or album link could be read from this. A spotify.link short link does not work: open it, and paste the address it leads to.';
    const NO_APPLE_MUSIC_PLAYLIST_READ = "No playlist could be read from this Apple Music link. Expected a public playlist's link with its storefront and its id, like https://music.apple.com/us/playlist/todays-hits/pl.f4d106fed2bd41149aaacabb233eb5eb From Apple Music, an album, a song, an artist or a playlist in your own library cannot be added.";
    const CREDENTIALS_MISSING = 'Spotify Credentials missing. Please add the environment variables to use this feature.';

    it('adds a ListenBrainz playlist by its link, under its lower-case id, with no Spotify credentials set', async () => {
        spotifyCredentials('');
        listenBrainz.mockResolvedValue(roadMix);
        metadata.mockResolvedValue({ data: {} });

        expect(await call('POST', { search: `https://listenbrainz.org/playlist/${LB.toUpperCase()}/` })).toEqual({ status: 200, json: { items: [ROAD_MIX, SAVED] } });
        expect(read('spotify_saved_items.json')).toEqual([SAVED, ROAD_MIX]);
        expect(listenBrainz.mock.calls.map(([url]) => url)).toEqual([`https://api.listenbrainz.org/1/playlist/${LB}`]);
        expect(getSpotifyData).not.toHaveBeenCalled();
    });

    it('refuses a ListenBrainz playlist that is already added, also when its link names another host and has the id in upper case', async () => {
        write('spotify_saved_items.json', [SAVED, ROAD_MIX]);
        listenBrainz.mockResolvedValue(roadMix);
        metadata.mockResolvedValue({ data: {} });

        expect(await call('POST', { search: `beta.listenbrainz.org/playlist/${LB.toUpperCase()}` })).toEqual({ status: 400, json: { error: `Road Mix (id: ${LB}) is already added.` } });
        expect(read('spotify_saved_items.json')).toEqual([SAVED, ROAD_MIX]);
    });

    it("gives ListenBrainz's reason for a playlist it does not show, and saves nothing", async () => {
        listenBrainz.mockRejectedValue(new AxiosError('Request failed with status code 404', 'ERR_BAD_REQUEST', undefined, undefined, { status: 404 } as AxiosResponse));

        expect(await call('POST', { search: `https://listenbrainz.org/playlist/${LB}` })).toEqual({ status: 500, json: { error: `ListenBrainz has no public playlist ${LB}: it may be private or deleted` } });
        expect(read('spotify_saved_items.json')).toEqual([SAVED]);
    });

    it('adds an Apple Music playlist by its link, under its storefront in lower case, with no Spotify credentials set', async () => {
        spotifyCredentials('');
        listenBrainz.mockResolvedValue(dinnerMix);

        expect(await call('POST', { search: `https://music.apple.com/US/playlist/dinner-mix/${APPLE}?l=en-GB` })).toEqual({ status: 200, json: { items: [DINNER_MIX, SAVED] } });
        expect(read('spotify_saved_items.json')).toEqual([SAVED, DINNER_MIX]);
        expect(listenBrainz.mock.calls.map(([url]) => url)).toEqual([`https://music.apple.com/us/playlist/${APPLE}`]);
        expect(getSpotifyData).not.toHaveBeenCalled();
    });

    it('says how many tracks Apple Music lists of a playlist whose page says that more follow, and saves it like any other', async () => {
        listenBrainz.mockResolvedValue({ data: dinnerMix.data.replace('"sections":', '"nextIntent":{"$kind":"PlaylistPaginationIntent"},"sections":') });

        expect(await call('POST', { search: `https://music.apple.com/us/playlist/${APPLE}` })).toEqual({ status: 200, json: { items: [DINNER_MIX, SAVED], first_tracks: 1 } });
        expect(read('spotify_saved_items.json')).toEqual([SAVED, DINNER_MIX]);
    });

    it.each([
        ['on, every 2 days', { sync: true }, { sync: true, sync_interval: '2' }],
        ['off', { sync: false }, {}]
    ])('saves the automatic sync as chosen with the link: %s', async (_name, choice, saved) => {
        listenBrainz.mockResolvedValue(dinnerMix);

        await call('POST', { search: `https://music.apple.com/us/playlist/${APPLE}`, ...choice });

        expect(read('spotify_saved_items.json')).toEqual([SAVED, { ...DINNER_MIX, ...saved }]);
    });

    it.each([
        'https://music.apple.com/us/album/sempiternal/1440935467',
        `https://music.apple.com/playlist/${APPLE}`,
        'https://music.apple.com/library/playlist/p.AbCd3fGh1JkLmN'
    ])('answers an Apple Music link that is not a public playlist\'s, with its storefront and id, with the Apple Music refusal: it saves nothing and asks Apple Music nothing: %s', async search => {
        spotifyCredentials('set');

        expect(await call('POST', { search })).toEqual({ status: 400, json: { error: NO_APPLE_MUSIC_PLAYLIST_READ } });
        expect(listenBrainz).not.toHaveBeenCalled();
        expect(getSpotifyData).not.toHaveBeenCalled();
        expect(read('spotify_saved_items.json')).toEqual([SAVED]);
    });

    it('asks for the Spotify credentials when the link is Spotify\'s and they are not set, and saves nothing', async () => {
        spotifyCredentials('');

        expect(await call('POST', { search: 'https://open.spotify.com/playlist/37i9dQZF1EQqA6klNdJvwx' })).toEqual({ status: 400, json: { error: CREDENTIALS_MISSING } });
        expect(getSpotifyData).not.toHaveBeenCalled();
        expect(listenBrainz).not.toHaveBeenCalled();
        expect(read('spotify_saved_items.json')).toEqual([SAVED]);
    });

    it.each(['road mix', 'https://spotify.link/AbCdEf', 'https://listenbrainz.org/user/listener/playlists/'])('names the links it reads when it reads none from %j, with and without Spotify credentials', async search => {
        spotifyCredentials('');
        expect(await call('POST', { search })).toEqual({ status: 400, json: { error: NO_LINK_READ } });

        spotifyCredentials('set');
        expect(await call('POST', { search })).toEqual({ status: 400, json: { error: NO_LINK_READ } });
        expect(getSpotifyData).not.toHaveBeenCalled();
        expect(read('spotify_saved_items.json')).toEqual([SAVED]);
    });

    it('saves a Spotify album as an album, with the user and the label it was added under', async () => {
        spotifyCredentials('set');
        getSpotifyData.mockResolvedValueOnce({ type: 'spotify-album', id: 'a2', title: 'Album', image: 'cover.jpg', tracks: [] });

        const { status } = await call('POST', { search: 'spotify:album:a2', user_id: 'u1', label: 'Rock' });

        expect(status).toBe(200);
        expect(read('spotify_saved_items.json')[1]).toEqual({ type: 'spotify-album', uri: 'spotify:album:a2', id: 'a2', title: 'Album', image: 'cover.jpg', user: 'u1', label: 'Rock' });
    });

    it('saves an item in Plex with no account, group or automatic sync, also when they are sent with it', async () => {
        write('plex.json', { uri: 'http://plex.test:32400', token: 'token', id: 'machine' });
        listenBrainz.mockResolvedValue({ data: { MediaContainer: { size: 1, Metadata: [{ key: '/library/metadata/12345', guid: 'plex://album/1', title: 'Sempiternal', thumb: '/library/metadata/12345/thumb/1' }] } } });

        const { status } = await call('POST', { search: '/library/metadata/12345', user_id: 'u1', label: 'Gym', sync: true });

        expect(status).toBe(200);
        expect(read('spotify_saved_items.json')[1]).toEqual({ type: 'plex-media', uri: '/library/metadata/12345', id: 'plex://album/1', title: 'Sempiternal', image: expect.stringContaining('/api/plex/image') });
    });

    it('reads a playlist as the account it is added from, so that a private one can be added, and as the app without one', async () => {
        spotifyCredentials('set');
        const { encrypt } = await import('@spotify-to-plex/shared-utils/security/encrypt');
        // u2 first: a read that names no account must not take the first one
        write('spotify.json', ['u2', 'u1'].map(id => ({
            user: { id, name: id },
            access_token: { access_token: encrypt(`token of ${id}`), refresh_token: encrypt('refresh'), expires_in: 3600, token_type: 'Bearer' },
            expires_at: Date.now() + 3_600_000
        })));
        getSpotifyData.mockImplementation(async (api: SpotifyApi) => {
            const token = await api.getAccessToken();

            return token?.access_token === 'token of u2' ? { type: 'spotify-playlist', id: 'p2', title: 'Private Mix', image: '' } : null;
        });
        const refused = { status: 400, json: { error: 'No data found, it might be a private playlist' } };

        expect(await call('POST', { search: 'spotify:playlist:p2' })).toEqual(refused);
        expect(await call('POST', { search: 'spotify:playlist:p2', user_id: 'u1' })).toEqual(refused);
        expect(await call('POST', { search: 'spotify:playlist:p2', user_id: 'u2' })).toMatchObject({ status: 200 });
        expect(read('spotify_saved_items.json')[1]).toMatchObject({ id: 'p2', title: 'Private Mix', user: 'u2' });
    });

    it('says that Spotify gave no data for a link it has nothing for, and saves nothing', async () => {
        spotifyCredentials('set');
        getSpotifyData.mockResolvedValueOnce(null);

        expect(await call('POST', { search: 'spotify:playlist:p9' })).toEqual({ status: 400, json: { error: 'No data found, it might be a private playlist' } });
        expect(read('spotify_saved_items.json')).toEqual([SAVED]);
    });
});
