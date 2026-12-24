import axios from 'axios';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_MUSIC_SEARCH_CONFIG, DEFAULT_SEARCH_APPROACHES } from '@spotify-to-plex/music-search/config/default-config';

// The web app has no test runner, so its real /api/tidal handler runs here; Tidal's HTTP answers and the matching settings are made up
vi.mock('@/helpers/errors/generateError', async () => import('../../../web/src/helpers/errors/generateError'));
vi.mock('@spotify-to-plex/music-search/functions/getMusicSearchConfig', () => ({ getMusicSearchConfig: async () => ({ ...DEFAULT_MUSIC_SEARCH_CONFIG, searchApproaches: DEFAULT_SEARCH_APPROACHES }) }));

const song = (id: string, title: string) => ({ id, title, artists: ['Some Band'], album: 'Some Album', album_id: 'album-1' });
const headers = { 'x-ratelimit-remaining': '20', 'x-ratelimit-replenish-rate': '20', 'x-ratelimit-requested-tokens': '1' };
const sharing = { externalLinks: [{ href: 'https://tidal.com/track', meta: { type: 'TIDAL_SHARING' } }] };
const included = [{ type: 'artists', id: 'artist-1', attributes: { name: 'Some Band' } }, { type: 'albums', id: 'tidal-album', attributes: { title: 'Some Album' } }];
const trackData = (id: string, title: string) => ({ id, attributes: { title, ...sharing }, relationships: { artists: { data: [{ id: 'artist-1' }] }, albums: { data: [{ id: 'tidal-album' }] } } });

let dir: string;
let tidal: (url: string, params: Record<string, unknown>) => unknown;

async function lookUp(body: unknown) {
    const { default: handler } = await import('../../../web/pages/api/tidal/index');
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
    await handler({ method: 'POST', url: '/api/tidal', headers: {}, query: {}, body } as never, res as never);
    const answer = res.json.mock.calls[0]?.[0] as { id: string; tidal_ids: string[]; failed?: boolean }[];
    expect(answer).toBeInstanceOf(Array);

    return answer.map(({ id, tidal_ids, failed }) => [id, failed ? 'unanswered' : tidal_ids]);
}

describe('POST /api/tidal', () => {
    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'tidal-api-'));
        process.env.STORAGE_DIR = dir;
        writeFileSync(join(dir, 'track_links.json'), '[]');
        process.env.TIDAL_API_CLIENT_ID = 'fake-id';
        process.env.TIDAL_API_CLIENT_SECRET = 'fake-secret';
        vi.spyOn(axios, 'post').mockResolvedValue({ data: { access_token: 'token', expires_in: 86_400 } });
        vi.spyOn(axios, 'get').mockImplementation(async (url, config) => ({ headers, data: tidal(decodeURIComponent(url).toLowerCase(), config?.params) }));
    });

    afterEach(() => {
        vi.restoreAllMocks();
        rmSync(dir, { recursive: true, force: true });
        delete process.env.STORAGE_DIR;
        delete process.env.TIDAL_API_CLIENT_ID;
        delete process.env.TIDAL_API_CLIENT_SECRET;
    });

    it('gives a song that Tidal lacks no ids, and marks one that Tidal did not answer for', async () => {
        tidal = url => {
            if (url.includes('unanswered'))
                throw new Error('Tidal is down');

            if (url.endsWith('/v2/tracks'))
                return { data: [trackData('tidal-1', 'Found')], included };

            return { data: { relationships: { tracks: { data: url.includes('found') ? [{ id: 'tidal-1' }] : [] } } } };
        };

        expect(await lookUp({ type: 'spotify-playlist', items: [song('a', 'Found'), song('b', 'Lacking'), song('c', 'Unanswered')] })).toEqual([['a', ['tidal-1']], ['b', []], ['c', 'unanswered']]);
    });

    it('searches without the quotes where a search approach removes them', async () => {
        const searched: string[] = [];
        tidal = url => {
            searched.push(url.split('/').at(-1) ?? '');

            return {};
        };
        await lookUp({ type: 'spotify-playlist', items: [song('a', "Don't Stop")] });

        expect(searched).toEqual(["some band don't stop", 'some band dont stop']);
    });

    it('tells in the test of one song that a search failed, though another one found the song', async () => {
        tidal = url => {
            if (url.endsWith("don't stop"))
                throw new Error('Tidal is down');

            if (url.endsWith('/v2/tracks'))
                return { data: [trackData('tidal-1', "Don't Stop")], included };

            return { data: { relationships: { tracks: { data: [{ id: 'tidal-1' }] } } } };
        };
        const { default: handler } = await import('../../../web/pages/api/tidal/analyze');
        const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
        await handler({ method: 'POST', url: '/api/tidal/analyze', headers: {}, query: {}, body: { item: song('a', "Don't Stop") } } as never, res as never);

        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ failed: true, result: [expect.objectContaining({ id: 'tidal-1' })] }));
    });

    describe('for an album', () => {
        const items = [song('a', 'Found'), song('b', 'Later Page')];
        const onPage = Array.from({ length: 19 }, (_, index) => ({ id: `tidal-${index + 1}` }));
        const album = (url: string, params: Record<string, unknown>, later: () => unknown) => {
            if (url.includes('/relationships/albums'))
                return { data: [{ id: 'tidal-album' }], included: [{ type: 'albums', id: 'tidal-album', attributes: { title: 'Some Album' }, relationships: { artists: { links: { self: '/artists' } } } }] };

            if (url.endsWith('/relationships/items'))
                return { data: [...onPage, { id: 'tidal-20' }] };

            if (url.endsWith('/v2/tracks'))
                return (params['filter[id]'] as string[]).includes('tidal-1') ? { data: [trackData('tidal-1', 'Found')], included } : later();

            return { included };
        };

        it('marks a song when the rest of the album did not load', async () => {
            tidal = (url, params) => album(url, params, () => { throw new Error('Tidal is down') });

            expect(await lookUp({ type: 'spotify-album', items, album: { id: 'album-1', title: 'Some Album' } })).toEqual([['a', ['tidal-1']], ['b', 'unanswered']]);
        });

        it('gives a song that is not on the whole album no ids', async () => {
            tidal = (url, params) => album(url, params, () => ({ data: [trackData('tidal-20', 'Another')], included }));

            expect(await lookUp({ type: 'spotify-album', items, album: { id: 'album-1', title: 'Some Album' } })).toEqual([['a', ['tidal-1']], ['b', []]]);
        });

        it('marks every song when the search for the album fails', async () => {
            tidal = () => { throw new Error('Tidal is down') };

            expect(await lookUp({ type: 'spotify-album', items, album: { id: 'album-1', title: 'Some Album' } })).toEqual([['a', 'unanswered'], ['b', 'unanswered']]);
        });
    });
});
