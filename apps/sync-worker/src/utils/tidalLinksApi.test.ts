import axios, { AxiosError } from 'axios';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_MUSIC_SEARCH_CONFIG, DEFAULT_SEARCH_APPROACHES } from '@spotify-to-plex/music-search/config/default-config';

// The web app has no test runner, so its real /api/tidal handler runs here; Tidal's HTTP answers and the matching settings are made up
vi.mock('@/helpers/errors/generateError', async () => import('../../../web/src/helpers/errors/generateError'));
vi.mock('@spotify-to-plex/music-search/functions/getMusicSearchConfig', () => ({ getMusicSearchConfig: async () => ({ ...DEFAULT_MUSIC_SEARCH_CONFIG, matchFilters, searchApproaches: DEFAULT_SEARCH_APPROACHES }) }));

const song = (id: string, title: string, more: { duration_ms?: number; isrc?: string } = {}) => ({ id, title, artists: ['Some Band'], album: 'Some Album', album_id: 'album-1', ...more });
const limited = (retryAfter?: string) => new AxiosError('limited', 'ERR_BAD_REQUEST', undefined, undefined, { status: 429, headers: retryAfter ? { 'retry-after': retryAfter } : {}, data: {} } as never);
const sharing = { externalLinks: [{ href: 'https://tidal.com/track', meta: { type: 'TIDAL_SHARING' } }] };
const included = [{ type: 'artists', id: 'artist-1', attributes: { name: 'Some Band' } }, { type: 'albums', id: 'tidal-album', attributes: { title: 'Some Album' } }, { type: 'albums', id: 'hits', attributes: { title: 'Greatest Hits' } }];
const trackData = (id: string, title: string, more: { version?: string; duration?: string; isrc?: string } = {}, album = 'tidal-album') => ({ id, type: 'tracks', attributes: { title, ...more, ...sharing }, relationships: { artists: { data: [{ id: 'artist-1' }] }, albums: { data: [{ id: album }] } } });

const search = 'https://openapi.tidal.com/v2/searchresults';
/** Tidal's answer to a search: one search result, which names what it found. */
const found = (kind: 'albums' | 'tracks', ...ids: string[]) => ({ data: [{ id: 'opaque', type: 'searchResults', relationships: { [kind]: { data: ids.map(id => ({ id, type: kind })) } } }] });

let dir: string;
let { matchFilters } = DEFAULT_MUSIC_SEARCH_CONFIG;
let tidal: (url: string, params: Record<string, unknown>) => unknown;

/** Tidal with these songs: every search finds them all, in this order. */
function hasSongs(...songs: ReturnType<typeof trackData>[]) {
    tidal = (url, params) => {
        if (url === search)
            return found('tracks', ...songs.map(({ id }) => id));

        const isrc = params['filter[isrc]'];
        if (isrc === 'NONE')
            throw new Error('Tidal refuses this code');

        return { data: songs.filter(({ id, attributes }) => isrc ? attributes.isrc === isrc : (params['filter[id]'] as string[]).includes(id)), included };
    };
}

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
        ({ matchFilters } = DEFAULT_MUSIC_SEARCH_CONFIG);
        dir = mkdtempSync(join(tmpdir(), 'tidal-api-'));
        process.env.STORAGE_DIR = dir;
        writeFileSync(join(dir, 'track_links.json'), '[]');
        process.env.TIDAL_API_CLIENT_ID = 'fake-id';
        process.env.TIDAL_API_CLIENT_SECRET = 'fake-secret';
        vi.spyOn(axios, 'post').mockResolvedValue({ data: { access_token: 'token', expires_in: 86_400 } });
        vi.spyOn(axios, 'get').mockImplementation(async (url, config) => ({ headers: {}, data: tidal(decodeURIComponent(url).toLowerCase(), config?.params) }));
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
        rmSync(dir, { recursive: true, force: true });
        delete process.env.STORAGE_DIR;
        delete process.env.TIDAL_API_CLIENT_ID;
        delete process.env.TIDAL_API_CLIENT_SECRET;
        delete process.env.TIDAL_API_COUNTRY_CODE;
    });

    it('gives a song that Tidal lacks no ids, and marks one that Tidal did not answer for', async () => {
        tidal = (url, params) => {
            const words = String(params['filter[query]']);
            if (words.includes('unanswered'))
                throw new Error('Tidal is down');

            if (url.endsWith('/v2/tracks'))
                return { data: [trackData('tidal-1', 'Found')], included };

            return words.includes('found') ? found('tracks', 'tidal-1') : found('tracks');
        };

        expect(await lookUp({ type: 'spotify-playlist', items: [song('a', 'Found'), song('b', 'Lacking'), song('c', 'Unanswered')] })).toEqual([['a', ['tidal-1']], ['b', []], ['c', 'unanswered']]);
    });

    it('waits as long as Tidal asks when it limits the searches', async () => {
        vi.useFakeTimers();
        const asked: number[] = [];
        const start = Date.now();
        tidal = (url) => {
            asked.push(Date.now() - start);
            if (asked.length < 3)
                throw limited(asked.length === 1 ? '4' : undefined);

            return url.endsWith('/v2/tracks') ? { data: [trackData('tidal-1', 'Found')], included } : found('tracks', 'tidal-1');
        };
        const answer = lookUp({ items: [song('a', 'Found')] });
        await vi.runAllTimersAsync();

        expect(await answer).toEqual([['a', ['tidal-1']]]);
        expect(asked).toEqual([0, 4000, 6000, 6000]);
    });

    it('marks a song as unanswered when Tidal limits every try', async () => {
        vi.useFakeTimers();
        const get = vi.mocked(axios.get);
        tidal = () => { throw limited('4') };
        const answer = lookUp({ items: [song('a', 'Found', { isrc: 'NLA321700001' })] });
        await vi.runAllTimersAsync();

        expect(await answer).toEqual([['a', 'unanswered']]);
        expect(get.mock.calls.filter(([url]) => url.endsWith('/tracks'))).toHaveLength(3);
    });

    it('searches without the quotes where a search approach removes them', async () => {
        const searched: unknown[] = [];
        tidal = (url, params) => {
            searched.push([url, params['filter[query]']]);

            return { data: [] };
        };
        await lookUp({ type: 'spotify-playlist', items: [song('a', "Don't Stop")] });

        expect(searched).toEqual([[search, "some band don't stop"], [search, 'some band dont stop']]);
    });

    it('tells in the test of one song that a search failed, though another one found the song', async () => {
        tidal = (url, params) => {
            if (params['filter[query]'] === "some band don't stop")
                throw new Error('Tidal is down');

            if (url.endsWith('/v2/tracks'))
                return { data: [trackData('tidal-1', "Don't Stop")], included };

            return found('tracks', 'tidal-1');
        };
        const { default: handler } = await import('../../../web/pages/api/tidal/analyze');
        const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
        await handler({ method: 'POST', url: '/api/tidal/analyze', headers: {}, query: {}, body: { item: song('a', "Don't Stop") } } as never, res as never);

        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ failed: true, result: [expect.objectContaining({ id: 'tidal-1' })] }));
    });

    it('shows in the test of one song that its ISRC found it, though its name scores low', async () => {
        hasSongs(trackData('tidal-1', 'Another Name', { isrc: 'NLA321700001' }));
        const { default: handler } = await import('../../../web/pages/api/tidal/analyze');
        const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
        await handler({ method: 'POST', url: '/api/tidal/analyze', headers: {}, query: {}, body: { item: song('a', 'Found', { isrc: 'NLA321700001' }) } } as never, res as never);
        const { queries } = res.json.mock.calls[0]?.[0] as { queries: { approach: string; isrc?: string; result: { matching: { isMatchingApproach: boolean; title: { match: boolean } } }[] }[] };
        const [byIsrc, byName] = queries;

        expect(byIsrc).toMatchObject({ approach: 'ISRC', isrc: 'NLA321700001', result: [{ id: 'tidal-1', matching: { isMatchingApproach: true, title: { match: false } } }] });
        expect(byName?.result[0]?.matching.isMatchingApproach).toBe(false);
    });

    it.each([
        ['Found', 'Radio Edit', 'Found (Radio Edit)'],
        ['Found', '(Radio Edit)', 'Found (Radio Edit)'],
        ['Found [Radio Edit]', 'radio edit', 'Found [Radio Edit]'],
        ['Found Live Forever', 'Live', 'Found Live Forever (Live)'],
        ['Found', undefined, 'Found']
    ])('shows "%s" with the version "%s" as "%s"', async (title, version, shown) => {
        hasSongs(trackData('tidal-1', title, { version }));
        const { default: handler } = await import('../../../web/pages/api/tidal/analyze');
        const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
        await handler({ method: 'POST', url: '/api/tidal/analyze', headers: {}, query: {}, body: { item: song('a', 'Found') } } as never, res as never);

        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ result: [expect.objectContaining({ title: shown })] }));
    });

    it('shows in the test of one song every copy under its ISRC, and which ones have the right length', async () => {
        const copies = Array.from({ length: 12 }, (_, index) => trackData(`copy-${index}`, 'Found', { isrc: 'NLA321700001', duration: 'PT3M20S' }));
        hasSongs(...copies, trackData('album-cut', 'Found', { isrc: 'NLA321700001', duration: 'PT4M50S' }));
        const { default: handler } = await import('../../../web/pages/api/tidal/analyze');
        const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
        await handler({ method: 'POST', url: '/api/tidal/analyze', headers: {}, query: {}, body: { item: song('a', 'Found', { isrc: 'NLA321700001', duration_ms: 200_000 }) } } as never, res as never);
        const { queries } = res.json.mock.calls[0]?.[0] as { queries: { result: { id: string; matching?: { isMatchingApproach: boolean } }[] }[] };

        expect(queries[0]?.result.filter(({ matching }) => matching?.isMatchingApproach)).toHaveLength(12);
        expect(queries[0]?.result.find(({ id }) => id === 'album-cut')?.matching?.isMatchingApproach).toBe(false);
    });

    it.each([['One', 'Remastered'], ['One', '2015 Paisley Park Remaster'], ['ハート', 'Album Version']])('finds "%s" when Tidal only has its version "%s"', async (title, version) => {
        hasSongs(trackData('tidal-1', title, { version }));

        expect(await lookUp({ items: [song('a', title)] })).toEqual([['a', ['tidal-1']]]);
    });

    it('puts the plain song before a live one when the wanted length is unknown', async () => {
        hasSongs(trackData('live', 'Found', { version: 'Live', duration: 'PT5M' }), trackData('plain', 'Found', { duration: 'PT3M20S' }));

        expect(await lookUp({ items: [song('a', 'Found')] })).toEqual([['a', ['plain', 'live']]]);
    });

    it("reads Tidal's version where a rule asks for it", async () => {
        matchFilters = ['artist:match AND title:match AND version:match'];
        hasSongs(trackData('live', 'Found', { version: 'Live' }), trackData('remaster', 'Found', { version: 'Remastered 2011' }));

        expect(await lookUp({ items: [song('a', 'Found')] })).toEqual([['a', ['remaster']]]);
    });

    it('takes the copy of the same length when one ISRC names two edits', async () => {
        hasSongs(trackData('album-cut', 'Found', { isrc: 'NLA321700001', duration: 'PT4M50S' }), trackData('radio-edit', 'Found', { isrc: 'NLA321700001', duration: 'PT3M20S' }));

        expect(await lookUp({ items: [song('a', 'Found', { isrc: 'NLA321700001', duration_ms: 200_000 })] })).toEqual([['a', ['radio-edit']]]);
    });

    it('finds a song by its ISRC, whatever Tidal calls it, without a search, and puts its own album first', async () => {
        const asked: string[] = [];
        hasSongs(trackData('on-hits', 'Another Name', { isrc: 'NLA321700001' }, 'hits'), trackData('tidal-1', 'Another Name', { isrc: 'NLA321700001', duration: 'PT3M20S' }));
        const answer = tidal;
        tidal = (url, params) => {
            asked.push(url);

            return answer(url, params);
        };

        expect(await lookUp({ items: [song('a', 'Found', { isrc: 'nl-a32-17-00001', duration_ms: 200_000 })] })).toEqual([['a', ['tidal-1', 'on-hits']]]);
        expect(asked).toEqual(['https://openapi.tidal.com/v2/tracks']);
    });

    it('searches by name when the ISRC finds a song of another length, or no song', async () => {
        hasSongs(trackData('wrong', 'Other', { isrc: 'NLA321700001', duration: 'PT9M' }), trackData('tidal-1', 'Found', { duration: 'PT3M20S' }));

        expect(await lookUp({ items: [song('a', 'Found', { isrc: 'NLA321700001', duration_ms: 200_000 }), song('b', 'Found', { isrc: 'NLA321700002' }), song('c', 'Lacking', { isrc: 'none' })] }))
            .toEqual([['a', ['tidal-1']], ['b', ['tidal-1']], ['c', []]]);
    });

    it('puts the version with the wanted name and length first, for each of two songs with one name', async () => {
        hasSongs(trackData('remix', 'Found', { version: 'Jauz Remix', duration: 'PT3M20S' }), trackData('long', 'Found', { duration: 'PT1H1M5.5S' }), trackData('short', 'Found', { duration: 'PT3M20S' }));
        const [short, long] = await lookUp({ items: [song('a', 'Found', { duration_ms: 200_000 }), song('b', 'Found', { duration_ms: 3_665_500 })] });

        expect(short?.[1]?.[0]).toBe('short');
        expect(long?.[1]?.[0]).toBe('long');
    });

    it.each([[undefined, undefined], [' au ', 'AU'], ['YOUR_TWO_LETTER_COUNTRY_CODE', undefined]])('asks for the songs of the country in TIDAL_API_COUNTRY_CODE: %s gives %s', async (setting, country) => {
        if (setting)
            process.env.TIDAL_API_COUNTRY_CODE = setting;

        const countries = new Set<unknown>();
        tidal = (_, params) => {
            countries.add(params.countryCode);

            return found('tracks');
        };
        await lookUp({ items: [song('a', 'Found')] });

        expect([...countries]).toEqual([country]);
    });

    it('looks up a song again once the country is another one, and gives the old link nowhere', async () => {
        const missing = [song('a', 'Found', { duration_ms: 200_000 })] as never[];
        const { findMissingTidalTracks } = await import('./findMissingTidalTracks');
        const { default: download } = await import('../../../web/pages/api/download/index');
        const { default: cached } = await import('../../../web/pages/api/tidal/cached');
        const call = async (handler: typeof cached, body: unknown) => {
            const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis(), send: vi.fn(), setHeader: vi.fn() };
            await handler({ method: 'POST', url: '/', headers: {}, query: {}, body } as never, res as never);

            return (res.json.mock.calls[0] ?? res.send.mock.calls[0])?.[0] as unknown;
        };
        const shown = async () => [await call(cached, { items: missing }), await call(download, { type: 'tidal', tracks: 'a' })];

        hasSongs(trackData('anywhere', 'Found', { duration: 'PT3M20S' }));
        expect(await findMissingTidalTracks(missing)).toEqual([{ id: 'a', tidal_id: 'anywhere' }]);
        hasSongs(trackData('australian', 'Found', { duration: 'PT3M20S' }));
        expect(await findMissingTidalTracks(missing)).toEqual([{ id: 'a', tidal_id: 'anywhere' }]);
        expect(await shown()).toEqual([[expect.objectContaining({ tidal_ids: ['anywhere'] })], 'https://tidal.com/browse/track/anywhere']);

        process.env.TIDAL_API_COUNTRY_CODE = 'AU';
        expect(await shown()).toEqual([[], '']);
        tidal = () => { throw new Error('Tidal is down'); };
        expect(await findMissingTidalTracks(missing)).toEqual([{ id: 'a', tidal_id: 'anywhere' }]);
        expect(await shown()).toEqual([[], '']);
        hasSongs();
        expect(await findMissingTidalTracks(missing)).toEqual([]);
        hasSongs(trackData('australian', 'Found', { duration: 'PT3M20S' }));
        expect(await findMissingTidalTracks(missing)).toEqual([{ id: 'a', tidal_id: 'australian' }]);
        expect(await shown()).toEqual([[expect.objectContaining({ tidal_ids: ['australian'] })], 'https://tidal.com/browse/track/australian']);

        hasSongs(trackData('anywhere', 'Found', { duration: 'PT3M20S' }));
        delete process.env.TIDAL_API_COUNTRY_CODE;
        expect(await findMissingTidalTracks(missing)).toEqual([{ id: 'a', tidal_id: 'anywhere' }]);
    });

    describe('for an album', () => {
        const items = [song('a', 'Found'), song('b', 'Later Page')];
        const onPage = Array.from({ length: 19 }, (_, index) => ({ id: `tidal-${index + 1}`, type: 'tracks' }));
        const lastPage = { data: [{ id: 'tidal-20', type: 'tracks' }, { id: 'clip', type: 'videos' }] };
        const album = (url: string, params: Record<string, unknown>, later: () => unknown) => {
            if (url === search)
                return found('albums', 'other-album', 'tidal-album');

            if (url.endsWith('/v2/albums'))
                return { data: [{ id: 'tidal-album', type: 'albums', attributes: { title: 'Some Album' }, relationships: { artists: { data: [{ id: 'artist-1', type: 'artists' }] } } }], included };

            if (url.endsWith('/v2/albums/tidal-album/relationships/items'))
                return params['page[cursor]'] === 'second' ? lastPage : { data: onPage, links: { meta: { nextCursor: 'second' } } };

            const ids = params['filter[id]'] as string[];
            if (!url.endsWith('/v2/tracks') || ids.includes('clip'))
                throw new Error(`Tidal knows no ${url}`);

            return ids.includes('tidal-1') ? { data: [trackData('tidal-1', 'Found')], included } : later();
        };

        it('finds a song on a later page, by its name or its ISRC', async () => {
            tidal = (url, params) => album(url, params, () => ({ data: [trackData('tidal-20', 'Later Page')], included }));
            expect(await lookUp({ type: 'spotify-album', items, album: { id: 'album-1', title: 'Some Album' } })).toEqual([['a', ['tidal-1']], ['b', ['tidal-20']]]);

            tidal = (url, params) => album(url, params, () => ({ data: [trackData('tidal-20', 'Another Name', { isrc: 'NLA321700001' })], included }));
            expect(await lookUp({ type: 'spotify-album', items: [song('b', 'Later Page', { isrc: 'NLA321700001' })], album: { id: 'album-1', title: 'Some Album' } })).toEqual([['b', ['tidal-20']]]);
        });

        it('puts the song of the wanted length first, wherever it is on the album', async () => {
            const data = [trackData('long', 'Found', { duration: 'PT7M' }), trackData('short', 'Found', { duration: 'PT3M20S' })];
            tidal = (url, params) => (url.endsWith('/v2/tracks') ? { data, included } : album(url, params, () => ({})));
            const answer = await lookUp({ type: 'spotify-album', items: [song('a', 'Found', { duration_ms: 200_000 })], album: { id: 'album-1', title: 'Some Album' } });

            expect(answer).toEqual([['a', ['short', 'long']]]);
        });

        it('reads the later page from the link alone', async () => {
            tidal = (url, params) => {
                const answer = album(url, params, () => ({ data: [trackData('tidal-20', 'Later Page')], included })) as { links?: unknown };

                return answer.links ? { ...answer, links: { next: '/albums/tidal-album/relationships/items?countryCode=NL&page%5Bcursor%5D=second' } } : answer;
            };

            expect(await lookUp({ type: 'spotify-album', items, album: { id: 'album-1', title: 'Some Album' } })).toEqual([['a', ['tidal-1']], ['b', ['tidal-20']]]);
        });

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
