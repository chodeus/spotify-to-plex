import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { PlexMusicSearchConfig } from '@spotify-to-plex/plex-music-search/types/PlexMusicSearchConfig';
import type { PlexTrack } from '@spotify-to-plex/plex-music-search/types/PlexTrack';
import type { Track } from '@spotify-to-plex/shared-types/spotify/Track';
import { DEFAULT_MATCH_FILTERS, DEFAULT_SEARCH_APPROACHES, DEFAULT_TEXT_PROCESSING } from '@spotify-to-plex/music-search/config/default-config';

// Plex and MusicBrainz are stubbed; the cache file, the ISRC step, the merge and the re-check rules are real
vi.mock('@spotify-to-plex/plex-music-search/functions/getById', () => ({ getById: vi.fn() }));
vi.mock('@spotify-to-plex/plex-music-search/functions/search', () => ({ search: vi.fn() }));
vi.mock('@spotify-to-plex/plex-music-search/functions/searchAlbum', () => ({ searchAlbum: vi.fn() }));
vi.mock('@spotify-to-plex/plex-music-search/functions/findTracksByMusicBrainzIds', () => ({ findTracksByMusicBrainzIds: vi.fn() }));
vi.mock('@spotify-to-plex/shared-utils/musicbrainz/getMusicBrainzTrackIdsByIsrc', () => ({ getMusicBrainzTrackIdsByIsrc: vi.fn() }));
// The web app's aliases, pointed at the real files: the web app has no test runner of its own
vi.mock('@/helpers/errors/generateError', async () => import('../../../web/src/helpers/errors/generateError'));
vi.mock('cronjob/matchPlaylistTracks', async () => import('./matchPlaylistTracks'));
vi.mock('cronjob/matchAlbumTracks', async () => import('./matchAlbumTracks'));

const { getById } = await import('@spotify-to-plex/plex-music-search/functions/getById');
const { search } = await import('@spotify-to-plex/plex-music-search/functions/search');
const { searchAlbum } = await import('@spotify-to-plex/plex-music-search/functions/searchAlbum');
const { findTracksByMusicBrainzIds } = await import('@spotify-to-plex/plex-music-search/functions/findTracksByMusicBrainzIds');
const { getMusicBrainzTrackIdsByIsrc } = await import('@spotify-to-plex/shared-utils/musicbrainz/getMusicBrainzTrackIdsByIsrc');
const { matchPlaylistTracks } = await import('./matchPlaylistTracks');
const { matchAlbumTracks } = await import('./matchAlbumTracks');
const { findMissingTracks } = await import('../utils/findMissingTracks');
const { default: tracksHandler } = await import('../../../web/pages/api/plex/tracks');

const getByIdMock = getById as unknown as Mock;
const searchMock = search as unknown as Mock;
const searchAlbumMock = searchAlbum as unknown as Mock;
const findMock = findTracksByMusicBrainzIds as unknown as Mock;
const lookupMock = getMusicBrainzTrackIdsByIsrc as unknown as Mock;

const config = { uri: 'http://plex.test:32400', token: 'token', musicSearchConfig: { textProcessing: { filterOutWords: [] } } } as unknown as PlexMusicSearchConfig;
const track: Track = { id: 'spotify-1', title: 'Song', album: 'Album', artists: ['Artist'], album_id: 'album-1', duration_ms: 200_000, isrc: 'XXA000000001' };

function plexTrack(id: string, durationMs = 200_000, album?: PlexTrack['album']): PlexTrack {
    return { id, guid: `plex://track/${id}`, title: 'Song', image: '', src: '', artist: { id: 'artist', title: 'Artist' }, album, duration_ms: durationMs };
}

// The title search answers every track with these Plex tracks
function searchFinds(...found: PlexTrack[]) {
    searchMock.mockImplementation(async (_config: unknown, items: Track[]) => items.map(item => (
        { id: item.id, artist: item.artists[0], title: item.title, album: item.album, result: found }
    )));
}

const DAY = 24 * 60 * 60 * 1000;
let dir: string;
const link = (extra: object, spotifyId = 'spotify-1', plexId = '/library/metadata/1') => ({ spotify_id: spotifyId, plex_id: [plexId], plex_checked_at: Date.now(), ...extra });
const writeLinks = (...links: object[]) => { writeFileSync(join(dir, 'track_links.json'), JSON.stringify(links)) };
const writeLink = (extra: object) => { writeLinks(link(extra)) };
const savedLinks = () => JSON.parse(readFileSync(join(dir, 'track_links.json'), 'utf8'));
const savedLink = () => savedLinks()[0];

async function postTracks(body: unknown) {
    let status = 200;
    let json: unknown;
    const res = {
        status(code: number) {
            status = code;

            return res;
        },
        json(data: unknown) {
            json = data;

            return res;
        },
        setHeader() { return res },
        end() { return res }
    };
    await tracksHandler({ method: 'POST', url: '/api/plex/tracks', headers: {}, query: {}, body } as never, res as never);

    return { status, json };
}
const ids = (result: { result: PlexTrack[] }[]) => result.map(item => item.result.map(found => found.id));

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'match-playlist-'));
    process.env.STORAGE_DIR = dir;
    // A missing config file is written back unawaited, after the test has removed the folder
    writeFileSync(join(dir, 'plex.json'), JSON.stringify({ uri: 'http://plex.test:32400', token: 'token' }));
    writeFileSync(join(dir, 'match-filters.json'), JSON.stringify(DEFAULT_MATCH_FILTERS));
    writeFileSync(join(dir, 'text-processing.json'), JSON.stringify(DEFAULT_TEXT_PROCESSING));
    writeFileSync(join(dir, 'search-approaches.json'), JSON.stringify(DEFAULT_SEARCH_APPROACHES));

    for (const mock of [getByIdMock, searchMock, searchAlbumMock, findMock, lookupMock])
        mock.mockReset();
    getByIdMock.mockImplementation(async (_config: unknown, id: string) => plexTrack(id));
    lookupMock.mockResolvedValue({ status: 'not-found' });
    searchFinds();
    vi.spyOn(console, 'log').mockImplementation(() => { /* expected */ });
});

afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
    delete process.env.STORAGE_DIR;
});

describe('matchPlaylistTracks', () => {
    it('matches a track the title search misses by its ISRC and saves it as an ISRC match', async () => {
        lookupMock.mockResolvedValue({ status: 'found', trackIds: ['mb-1'], releaseTitles: ['Album'] });
        findMock.mockImplementation(async (_config: unknown, _artist: string, album: string) => (album == 'Album' ? [plexTrack('/library/metadata/7')] : []));

        const { result } = await matchPlaylistTracks(config, [track]);

        expect(ids(result)).toEqual([['/library/metadata/7']]);
        expect(savedLink()).toMatchObject({ plex_id: ['/library/metadata/7'], plex_matched_by: 'isrc' });
    });

    it('leaves a link confirmed this week to the cache without a refresh', async () => {
        writeLink({});
        searchFinds(plexTrack('/library/metadata/2'));

        const { result } = await matchPlaylistTracks(config, [track]);

        expect(ids(result)).toEqual([['/library/metadata/1']]);
        expect(searchMock).not.toHaveBeenCalled();
    });

    it('replaces a title link with the new match on a refresh', async () => {
        writeLink({});
        searchFinds(plexTrack('/library/metadata/2'));

        const { result } = await matchPlaylistTracks(config, [track], 'all');

        expect(ids(result)).toEqual([['/library/metadata/2']]);
        expect(savedLink().plex_id).toEqual(['/library/metadata/2']);
    });

    it('keeps the saved link on a refresh whose search finds nothing', async () => {
        writeLink({});

        const { result } = await matchPlaylistTracks(config, [track], 'all');

        expect(searchMock).toHaveBeenCalledOnce();
        expect(ids(result)).toEqual([['/library/metadata/1']]);
        expect(savedLink().plex_id).toEqual(['/library/metadata/1']);
    });

    it('keeps an ISRC link on a refresh whose title search finds another recording', async () => {
        writeLink({ plex_matched_by: 'isrc' });
        searchFinds(plexTrack('/library/metadata/2'));

        const { result } = await matchPlaylistTracks(config, [track], 'all');

        expect(searchMock).toHaveBeenCalledOnce();
        expect(ids(result)).toEqual([['/library/metadata/1']]);
        expect(savedLink()).toMatchObject({ plex_id: ['/library/metadata/1'], plex_matched_by: 'isrc' });
    });

    it('drops a saved link whose length contradicts the track and searches again', async () => {
        writeLink({});
        getByIdMock.mockImplementation(async (_config: unknown, id: string) => plexTrack(id, 400_000));
        searchFinds(plexTrack('/library/metadata/2'));

        const { result } = await matchPlaylistTracks(config, [track]);

        expect(ids(result)).toEqual([['/library/metadata/2']]);
        expect(savedLink().plex_id).toEqual(['/library/metadata/2']);
    });
});

describe('matchPlaylistTracks listed twice', () => {
    it('looks up the saved link of a track listed twice once, and gives both listings its match', async () => {
        writeLink({});

        const { result } = await matchPlaylistTracks(config, [track, track]);

        expect(getByIdMock).toHaveBeenCalledOnce();
        expect(ids(result)).toEqual([['/library/metadata/1'], ['/library/metadata/1']]);
    });

    it('searches a new track listed twice once, and gives both listings its match', async () => {
        const other: Track = { ...track, id: 'spotify-2' };
        searchFinds(plexTrack('/library/metadata/2'));

        const { result } = await matchPlaylistTracks(config, [track, other, track]);

        expect(searchMock.mock.calls.map(call => call[1])).toEqual([[track, other]]);
        expect(ids(result)).toEqual([['/library/metadata/2'], ['/library/metadata/2'], ['/library/metadata/2']]);
    });

    it('gives both listings of a new track its ISRC match, and saves it, when Plex did not answer the title search', async () => {
        // Only a second search of the track would find a title match
        searchMock.mockImplementation(async (_config: unknown, items: Track[]) => items.map((item, index) => (
            { id: item.id, artist: item.artists[0], title: item.title, album: item.album, result: index == 0 ? [] : [plexTrack('/library/metadata/2')], failed: index == 0 }
        )));
        lookupMock.mockResolvedValue({ status: 'found', trackIds: ['mb-1'], releaseTitles: ['Album'] });
        findMock.mockImplementation(async (_config: unknown, _artist: string, album: string) => (album == 'Album' ? [plexTrack('/library/metadata/7')] : []));

        const { result } = await matchPlaylistTracks(config, [track, track]);

        expect(ids(result)).toEqual([['/library/metadata/7'], ['/library/metadata/7']]);
        expect(savedLink()).toMatchObject({ plex_id: ['/library/metadata/7'], plex_matched_by: 'isrc' });
    });

    it('searches each track with no id on its own', async () => {
        const noIds: Track[] = [{ ...track, id: '', title: 'One' }, { ...track, id: '', title: 'Two' }];
        searchMock.mockImplementation(async (_config: unknown, items: Track[]) => items.map(item => (
            { id: item.id, artist: item.artists[0], title: item.title, album: item.album, result: [plexTrack(`/library/metadata/${item.title}`)] }
        )));

        const { result } = await matchPlaylistTracks(config, noIds);

        expect(ids(result)).toEqual([['/library/metadata/One'], ['/library/metadata/Two']]);
    });

    it('lists a new track listed twice as missing once', async () => {
        const { result, answered, searched, standIns } = await matchPlaylistTracks(config, [track, track]);

        expect(answered.map(item => item.id)).toEqual(['spotify-1', 'spotify-1']);
        expect(findMissingTracks(searched, result, new Set(), standIns)).toEqual([track]);
    });
});

describe('matchPlaylistTracks answered', () => {
    it('leaves out a track whose saved link Plex did not answer for and the search could not place', async () => {
        writeLink({});
        getByIdMock.mockRejectedValue(new Error('connect ETIMEDOUT'));

        const { answered } = await matchPlaylistTracks(config, [track]);

        expect(answered).toEqual([]);
    });

    it('keeps a track whose saved link Plex did not answer for when the search places it', async () => {
        writeLink({});
        getByIdMock.mockRejectedValue(new Error('connect ETIMEDOUT'));
        searchFinds(plexTrack('/library/metadata/2'));

        const { answered } = await matchPlaylistTracks(config, [track]);

        expect(ids(answered)).toEqual([['/library/metadata/2']]);
    });

    it('keeps an ISRC link Plex did not answer for against a title match, and leaves it out', async () => {
        writeLink({ plex_matched_by: 'isrc' });
        getByIdMock.mockRejectedValue(new Error('connect ETIMEDOUT'));
        searchFinds(plexTrack('/library/metadata/2'));

        const { answered } = await matchPlaylistTracks(config, [track]);

        expect(answered).toEqual([]);
        expect(savedLink()).toMatchObject({ plex_id: ['/library/metadata/1'], plex_matched_by: 'isrc' });
    });

    it('leaves out a track whose ISRC lookup MusicBrainz did not answer', async () => {
        lookupMock.mockResolvedValue({ status: 'unavailable' });
        vi.spyOn(console, 'warn').mockImplementation(() => { /* expected */ });

        const { answered } = await matchPlaylistTracks(config, [track]);

        expect(answered).toEqual([]);
    });

    it('leaves out an unanswered hand pick', async () => {
        writeLink({ manual: true });
        getByIdMock.mockRejectedValue(new Error('connect ETIMEDOUT'));

        const { answered } = await matchPlaylistTracks(config, [track]);

        expect(answered).toEqual([]);
    });

    it('keeps a track Plex answered for but does not have, so the page lists it as missing', async () => {
        const { answered } = await matchPlaylistTracks(config, [track]);

        expect(answered).toEqual([expect.objectContaining({ id: 'spotify-1', result: [] })]);
    });

    it('leaves out a track whose search Plex did not answer', async () => {
        searchMock.mockImplementation(async (_config: unknown, items: Track[]) => items.map(item => (
            { id: item.id, artist: item.artists[0], title: item.title, album: item.album, result: [], failed: true }
        )));

        const { answered } = await matchPlaylistTracks(config, [track]);

        expect(answered).toEqual([]);
    });
});

// Through the sync's own missing-list step, with the tracks the sync hands it
describe('matchPlaylistTracks missing lists', () => {
    const plexDown = () => {
        getByIdMock.mockRejectedValue(new Error('connect ETIMEDOUT'));
        searchMock.mockImplementation(async (_config: unknown, items: Track[]) => items.map(item => (
            { id: item.id, artist: item.artists[0], title: item.title, album: item.album, result: [], failed: true }
        )));
    };

    it('keeps a saved link Plex did not answer for on the missing list the last sync gave it', async () => {
        writeLink({});
        plexDown();

        const { result, searched, standIns } = await matchPlaylistTracks(config, [track]);

        expect(findMissingTracks(searched, result, new Set(['spotify-1']), standIns)).toEqual([track]);
    });

    it('drops a hand pick Plex did not answer for from the missing list', async () => {
        writeLink({ manual: true });
        plexDown();

        const { result, searched, standIns } = await matchPlaylistTracks(config, [track]);

        expect(findMissingTracks(searched, result, new Set(['spotify-1']), standIns)).toEqual([]);
    });
});

describe('matchAlbumTracks', () => {
    beforeEach(() => {
        searchAlbumMock.mockImplementation(async (_config: unknown, items: Track[]) => items.map(item => (
            { id: item.id, artist: item.artists[0], title: item.title, album: item.album, result: [plexTrack('/library/metadata/2')] }
        )));
    });

    it('puts a hand pick in place of the search match', async () => {
        writeLink({ manual: true });

        const { result, unanswered } = await matchAlbumTracks(config, [track]);

        expect(ids(result)).toEqual([['/library/metadata/1']]);
        expect(unanswered).toBe(false);
    });

    it('says so when Plex did not answer for a hand pick', async () => {
        writeLink({ manual: true });
        getByIdMock.mockRejectedValue(new Error('connect ETIMEDOUT'));

        const { unanswered } = await matchAlbumTracks(config, [track]);

        expect(unanswered).toBe(true);
    });
});

describe('POST /api/plex/tracks', () => {
    const second: Track = { ...track, id: 'spotify-2', isrc: 'XXA000000002' };

    it('answers a playlist batch without the track Plex did not answer for', async () => {
        writeLinks(link({}), link({}, 'spotify-2', '/library/metadata/5'));
        getByIdMock.mockImplementation(async (_config: unknown, id: string) => {
            if (id == '/library/metadata/5')
                throw new Error('connect ETIMEDOUT');

            return plexTrack(id);
        });

        const { status, json } = await postTracks({ items: [track, second], type: 'spotify-playlist' });

        expect(status).toBe(200);
        expect((json as { id: string }[]).map(item => item.id)).toEqual(['spotify-1']);
    });

    it('searches a link due its weekly search on a plain load', async () => {
        writeLink({ plex_checked_at: Date.now() - 8 * DAY });
        searchFinds(plexTrack('/library/metadata/2'));

        const { json } = await postTracks({ items: [track], type: 'spotify-playlist' });

        expect(ids(json as { result: PlexTrack[] }[])).toEqual([['/library/metadata/2']]);
    });

    it('leaves a link due its weekly search to the sync on a fast load', async () => {
        writeLink({ plex_checked_at: Date.now() - 8 * DAY });
        searchFinds(plexTrack('/library/metadata/2'));

        const { json } = await postTracks({ items: [track], type: 'spotify-playlist', fast: true });

        expect(searchMock).not.toHaveBeenCalled();
        expect(ids(json as { result: PlexTrack[] }[])).toEqual([['/library/metadata/1']]);
        expect(savedLink().plex_id).toEqual(['/library/metadata/1']);
    });

    it('leaves a link Plex did not answer for unsearched on a fast load', async () => {
        writeLink({});
        getByIdMock.mockRejectedValue(new Error('connect ETIMEDOUT'));
        searchFinds(plexTrack('/library/metadata/2'));

        const { json } = await postTracks({ items: [track], type: 'spotify-playlist', fast: true });

        expect(searchMock).not.toHaveBeenCalled();
        expect(json).toEqual([]);
        expect(savedLink().plex_id).toEqual(['/library/metadata/1']);
    });

    it('searches a saved link again on Refresh', async () => {
        writeLink({});
        searchFinds(plexTrack('/library/metadata/2'));

        const { json } = await postTracks({ items: [track], type: 'spotify-playlist', refresh: true });

        expect(ids(json as { result: PlexTrack[] }[])).toEqual([['/library/metadata/2']]);
    });

    it('fails an album batch whose hand pick Plex did not answer for, and saves nothing', async () => {
        writeLink({ manual: true });
        getByIdMock.mockRejectedValue(new Error('connect ETIMEDOUT'));
        searchAlbumMock.mockImplementation(async (_config: unknown, items: Track[]) => items.map(item => (
            { id: item.id, artist: item.artists[0], title: item.title, album: item.album, result: [plexTrack('/library/metadata/2')] }
        )));

        const { status } = await postTracks({ items: [track], type: 'spotify-album', album: 'album-1' });

        expect(status).toBe(500);
        expect(savedLinks()).toEqual([expect.objectContaining({ spotify_id: 'spotify-1', plex_id: ['/library/metadata/1'], manual: true })]);
    });

    it('saves an album\'s matches and its album link', async () => {
        searchAlbumMock.mockImplementation(async (_config: unknown, items: Track[]) => items.map(item => (
            { id: item.id, artist: item.artists[0], title: item.title, album: item.album, result: [plexTrack('/library/metadata/2', 200_000, { id: '/library/metadata/100', title: 'Album' })] }
        )));

        const { status } = await postTracks({ items: [track], type: 'spotify-album', album: 'album-1' });

        expect(status).toBe(200);
        expect(savedLinks()).toEqual(expect.arrayContaining([
            expect.objectContaining({ spotify_id: 'spotify-1', plex_id: ['/library/metadata/2'] }),
            expect.objectContaining({ spotify_id: 'album-1', plex_id: ['/library/metadata/100'] })
        ]));
    });

    it('keeps an ISRC link on an album whose title search finds another recording', async () => {
        writeLink({ plex_matched_by: 'isrc' });
        searchAlbumMock.mockImplementation(async (_config: unknown, items: Track[]) => items.map(item => (
            { id: item.id, artist: item.artists[0], title: item.title, album: item.album, result: [plexTrack('/library/metadata/2')] }
        )));

        const { json } = await postTracks({ items: [track], type: 'spotify-album', album: 'album-1' });

        expect(ids(json as { result: PlexTrack[] }[])).toEqual([['/library/metadata/1']]);
        expect(savedLink()).toMatchObject({ plex_id: ['/library/metadata/1'], plex_matched_by: 'isrc' });
    });

    it('fails an album whose ISRC link Plex did not answer for, and keeps the link', async () => {
        writeLink({ plex_matched_by: 'isrc' });
        getByIdMock.mockRejectedValue(new Error('connect ETIMEDOUT'));
        searchAlbumMock.mockImplementation(async (_config: unknown, items: Track[]) => items.map(item => (
            { id: item.id, artist: item.artists[0], title: item.title, album: item.album, result: [plexTrack('/library/metadata/2')] }
        )));

        const { status } = await postTracks({ items: [track], type: 'spotify-album', album: 'album-1' });

        expect(status).toBe(500);
        expect(savedLink()).toMatchObject({ plex_id: ['/library/metadata/1'], plex_matched_by: 'isrc' });
    });

    it('refuses items that are not a list', async () => {
        const { status, json } = await postTracks({ items: { 0: track, length: 1 }, type: 'spotify-playlist' });

        expect({ status, json }).toEqual({ status: 400, json: { msg: 'No items given' } });
    });
});
