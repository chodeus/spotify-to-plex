import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import axios, { AxiosError, type AxiosResponse } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The web app has no test runner, so its real /api/spotify/items/[id] handler runs here. Faked: Spotify, and the requests to ListenBrainz
vi.mock('@/helpers/errors/generateError', async () => import('../../../web/src/helpers/errors/generateError'));
vi.mock('@spotify-to-plex/shared-utils/spotify/getAccessToken', () => ({ getAccessToken: vi.fn() }));
vi.mock('@spotify-to-plex/shared-utils/spotify/getSpotifyData', () => ({ getSpotifyData: vi.fn(async () => null) }));

const { getAccessToken } = await import('@spotify-to-plex/shared-utils/spotify/getAccessToken');
const { getSpotifyData } = await import('@spotify-to-plex/shared-utils/spotify/getSpotifyData');

const LB = '7f3d1c2a-9b4e-4c1d-8a6f-2e5b9c0d4a71';
const RECORDING = '863dd3b3-c525-427c-a0fb-faa75b1dde37';
const RELEASE = '386221ed-e25e-41cc-9e22-b9f7cac1626c';
const CREDENTIALS_MISSING = 'Spotify Credentials missing. Please add the environment variables to use this feature.';
// One track as api.listenbrainz.org answers it, and its own release as the metadata request does
const answer = { data: { playlist: { creator: 'listener', title: 'Road Mix', track: [{
    album: 'Sempiternal', creator: 'Bring Me the Horizon', duration: 227_552, title: 'Can You Feel My Heart',
    extension: { 'https://musicbrainz.org/doc/jspf#track': { additional_metadata: { artists: [{ artist_credit_name: 'Bring Me the Horizon' }] } } },
    identifier: [`https://musicbrainz.org/recording/${RECORDING}`]
}] } } };
const ownRelease = { data: { [RECORDING]: { release: { mbid: RELEASE, album_artist_name: 'Bring Me the Horizon' } } } };

let dir: string;
let listenBrainz: ReturnType<typeof vi.spyOn<typeof axios, 'get'>>;
let metadata: ReturnType<typeof vi.spyOn<typeof axios, 'post'>>;
const save = (...items: { id: string; uri: string; user?: string }[]) => {
    writeFileSync(join(dir, 'spotify_saved_items.json'), JSON.stringify(items.map(item => ({ type: 'spotify-playlist', title: 'Road Mix', image: '', ...item }))));
};
const spotifyCredentials = (value: string) => {
    vi.stubEnv('SPOTIFY_API_CLIENT_ID', value);
    vi.stubEnv('SPOTIFY_API_CLIENT_SECRET', value);
};

async function load(id: string) {
    const { default: handler } = await import('../../../web/pages/api/spotify/items/[id]');
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
    await handler({ method: 'GET', url: `/api/spotify/items/${id}`, headers: {}, query: { id } } as never, res as never);

    // Next answers 200 when no status was set
    return { status: res.status.mock.calls[0]?.[0] ?? 200, body: res.json.mock.calls[0]?.[0] };
}

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'items-api-'));
    process.env.STORAGE_DIR = dir;
    spotifyCredentials('');
    listenBrainz = vi.spyOn(axios, 'get').mockRejectedValue(new Error('no answer set for this request'));
    metadata = vi.spyOn(axios, 'post').mockRejectedValue(new Error('no answer set for this request'));
});

afterEach(() => {
    listenBrainz.mockRestore();
    metadata.mockRestore();
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
});

describe('GET /api/spotify/items/[id]', () => {
    it('gives a ListenBrainz playlist with no Spotify credentials set', async () => {
        save({ id: LB, uri: `listenbrainz:playlist:${LB}` });
        listenBrainz.mockResolvedValue(answer);
        metadata.mockResolvedValue(ownRelease);

        expect(await load(LB)).toEqual({ status: 200, body: {
            type: 'spotify-playlist', source: 'listenbrainz', id: LB, title: 'Road Mix', owner: 'listener', image: '',
            tracks: [{ id: RECORDING, title: 'Can You Feel My Heart', album: 'Sempiternal', artists: ['Bring Me the Horizon'], album_id: RELEASE, album_artist: 'Bring Me the Horizon', duration_ms: 227_552 }]
        } });
    });

    it("gives ListenBrainz's reason for a playlist it does not show", async () => {
        save({ id: LB, uri: `listenbrainz:playlist:${LB}` });
        listenBrainz.mockRejectedValue(new AxiosError('Request failed with status code 404', 'ERR_BAD_REQUEST', undefined, undefined, { status: 404 } as AxiosResponse));

        expect(await load(LB)).toEqual({ status: 400, body: { error: `ListenBrainz has no public playlist ${LB}: it may be private or deleted` } });
    });

    it('still asks for the Spotify credentials when the playlist is Spotify\'s', async () => {
        save({ id: 'p1', uri: 'spotify:playlist:p1' });

        expect(await load('p1')).toEqual({ status: 400, body: { error: CREDENTIALS_MISSING } });
        expect(await load('not-saved')).toEqual({ status: 400, body: { error: CREDENTIALS_MISSING } });
        expect(listenBrainz).not.toHaveBeenCalled();
    });

    it('answers an id that is not saved, and a missing list of saved items, as before', async () => {
        spotifyCredentials('set');
        expect(await load('not-saved')).toEqual({ status: 200, body: [] });

        save({ id: 'p1', uri: 'spotify:playlist:p1' });
        expect(await load('not-saved')).toEqual({ status: 400, body: { error: 'Item not found' } });
    });

    it.each([
        ['names the account when it can no longer be used', 'removed', undefined, /^The Spotify account that this was added from could not be used\. .* The reason$/],
        ['gives the reason alone when the account works', 'dean', { access_token: 'token' }, /^The reason$/],
        ['gives the reason alone when it was added without an account', undefined, undefined, /^The reason$/]
    ])('says why a playlist did not load: %s', async (_case, user, token, error) => {
        spotifyCredentials('set');
        vi.spyOn(console, 'log').mockReturnValue(undefined);
        vi.mocked(getAccessToken).mockResolvedValueOnce(token as never);
        vi.mocked(getSpotifyData).mockRejectedValueOnce(new Error('The reason'));
        save({ id: 'p1', uri: 'spotify:playlist:p1', user });

        expect(await load('p1')).toEqual({ status: 400, body: { error: expect.stringMatching(error) } });
    });
});
