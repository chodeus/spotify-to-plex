import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const DAY = 24 * 60 * 60 * 1000;
// A Spotify id is 22 characters: a shorter one gets no Spotify link
const sp = (name: string) => name.padEnd(22, '0');
const song = (id: string) => ({ id, title: `Song ${id}`, album: 'Album', album_id: 'x', artists: ['Artist'] });
// a1 misses t1 in Plex; a2 is complete
const albumTracks: Record<string, ReturnType<typeof song>[]> = { a1: [song('t1'), song('t2')], a2: [song('t3')] };
const albumData = (uri: string) => {
    const id = uri.split(':')[2] ?? '';

    return { type: 'spotify-album', id: sp(id), title: id, image: '', tracks: albumTracks[id] ?? [] };
};

const { loadSpotifyData, manualPicks, cache, connection } = vi.hoisted(() => ({ loadSpotifyData: vi.fn(), manualPicks: [] as object[], cache: { manualUnanswered: false, searchFailed: false, add: vi.fn() }, connection: { checked: false } }));

// The job finds its Plex connection only after the connection check has run
vi.mock('@spotify-to-plex/plex-config/functions/getSettings', () => ({ getSettings: async () => ({ uri: connection.checked ? 'http://plex.test:32400' : '', token: 'token' }) }));
vi.mock('@spotify-to-plex/plex-helpers/utils/ensurePlexConnection', () => ({ ensurePlexConnection: vi.fn(async () => { connection.checked = true }) }));
vi.mock('@spotify-to-plex/music-search/functions/getMusicSearchConfig', () => ({ getMusicSearchConfig: async () => ({ searchApproaches: [{ id: 'normal' }] }) }));
vi.mock('../utils/loadSpotifyData', () => ({ loadSpotifyData }));
vi.mock('../utils/getCachedPlexTracks', () => ({ getCachedPlexTracks: async () => ({ result: manualPicks, add: cache.add, manual: manualPicks, manualUnanswered: cache.manualUnanswered }) }));
vi.mock('../utils/findMissingTidalAlbums', () => ({ findMissingTidalAlbums: async () => [] }));
vi.mock('@spotify-to-plex/plex-music-search/functions/searchAlbum', () => ({
    searchAlbum: async (_config: unknown, tracks: { id: string; title: string; artists: string[]; album: string }[]) => tracks.map(track => ({
        id: track.id, title: track.title, artist: track.artists[0], album: track.album,
        ...(cache.searchFailed ? { result: [], failed: true } : { result: track.id == 't1' ? [] : [{ id: `/library/metadata/${track.id}` }] })
    }))
}));

const { syncAlbums } = await import('./albums');
const { RateLimitExceededError } = await import('@spotify-to-plex/shared-utils/spotify/RateLimitExceededError');

let dir: string;
const read = (file: string) => readFileSync(join(dir, file), 'utf8');
const enrol = (...albums: { id: string; interval: string }[]) => {
    writeFileSync(join(dir, 'spotify_saved_items.json'), JSON.stringify(albums.map(({ id, interval }) => (
        { type: 'spotify-album', id, title: id, uri: `spotify:album:${id}`, sync: true, sync_interval: interval }
    ))));
};
const saveState = (state: object) => { writeFileSync(join(dir, 'albums_sync_state.json'), JSON.stringify(state)) };
const readState = () => JSON.parse(read('albums_sync_state.json'));
const stored = (spotify: string[], syncedAt: number) => ({ synced_at: syncedAt, missing: { spotify: spotify.map(sp), tidal: [], lidarr: [], slskd: [] } });
// The listed albums by name, without the padding of their ids
const albumList = () => read('missing_albums_spotify.txt')
    .split('\n')
    .filter(Boolean)
    .map(line => line.split('/album/')[1]?.replace(/0+$/, ''));

beforeEach(() => {
    connection.checked = false;
    dir = mkdtempSync(join(tmpdir(), 'albums-job-'));
    process.env.STORAGE_DIR = dir;
    enrol({ id: 'a1', interval: '0' }, { id: 'a2', interval: '0' });
    loadSpotifyData.mockReset().mockImplementation(async (uri: string) => albumData(uri));
    manualPicks.length = 0;
    cache.manualUnanswered = false;
    cache.searchFailed = false;
    cache.add.mockReset();
    vi.spyOn(console, 'log').mockImplementation(() => { /* expected */ });
});

afterEach(() => { rmSync(dir, { recursive: true, force: true }) });

describe('syncAlbums missing lists', () => {
    it('lists an album with a missing track, and records a complete one as missing nothing', async () => {
        await syncAlbums(false);

        expect(albumList()).toEqual(['a1']);
        expect(JSON.parse(read('missing_albums_slskd.json')).map((track: { spotify_id: string }) => track.spotify_id)).toEqual(['t1']);
        expect(readState().a2.missing.spotify).toEqual([]);
    });

    it('counts the songs of each album and those Plex has', async () => {
        await syncAlbums(false);

        expect(readState()).toMatchObject({ a1: { songs: 2, found: 1 }, a2: { songs: 1, found: 1 } });
        expect(JSON.parse(read('sync_log.json')).albums).toMatchObject([{ id: 'a1', songs: 2, found: 1 }, { id: 'a2', songs: 1, found: 1 }]);
    });

    // Otherwise the album search finds nothing again and the track goes back to Lidarr and slskd
    it('counts a track matched by hand as found', async () => {
        manualPicks.push({ id: 't1', title: 'Song t1', artist: 'Artist', album: 'Album', result: [{ id: '/library/metadata/9' }] });

        await syncAlbums(false);

        expect(read('missing_albums_spotify.txt')).toBe('');
        expect(readState().a1.missing.slskd).toEqual([]);
    });

    // Saving the search's own match now would replace the hand-picked one as the album's
    it('leaves an album alone while Plex does not answer for a hand pick', async () => {
        saveState({ a1: stored(['a1'], Date.now() - 2 * DAY) });
        cache.manualUnanswered = true;
        vi.spyOn(console, 'error').mockImplementation(() => { /* expected */ });

        await syncAlbums(false);

        expect(cache.add).not.toHaveBeenCalled();
        expect(readState().a1.missing.spotify).toEqual([sp('a1')]);
    });

    // Saved now, every track would be listed missing
    it('leaves an album alone while Plex does not answer its search', async () => {
        saveState({ a2: stored([], Date.now() - 2 * DAY) });
        cache.searchFailed = true;
        vi.spyOn(console, 'error').mockImplementation(() => { /* expected */ });

        await syncAlbums(false);

        expect(cache.add).not.toHaveBeenCalled();
        expect(readState().a2.missing.spotify).toEqual([]);
    });

    it('drops an album that is complete now from the lists', async () => {
        saveState({ a2: stored(['a2'], Date.now() - 2 * DAY) });

        await syncAlbums(false);

        expect(albumList()).toEqual(['a1']);
    });

    it('keeps an album that could not load on the lists, and still rewrites them', async () => {
        const a1 = stored(['a1old'], Date.now() - DAY);
        saveState({ a1 });
        loadSpotifyData.mockImplementation(async (uri: string) => uri.endsWith('a1') ? null : albumData(uri));

        await syncAlbums(false);

        expect(albumList()).toEqual(['a1old']);
        expect(readState().a1).toEqual(a1);
    });

    it('logs why an album could not load, and syncs the others', async () => {
        loadSpotifyData.mockImplementation(async (uri: string) => uri.endsWith('a1') ? Promise.reject(new Error('Spotify has no album at this link. It may have been removed.')) : albumData(uri));

        await syncAlbums(false);

        const logs: { title: string; error?: string }[] = JSON.parse(read('sync_log.json')).albums;
        expect(logs.map(({ title, error }) => [title, error])).toEqual([['a1', 'Spotify has no album at this link. It may have been removed.'], ['a2', undefined]]);
        expect(Object.keys(readState())).toEqual(['a2']);
    });

    // Waiting for each album would hold up the whole sync, and a short limit may be over by the next one
    it('asks once for each album after one that Spotify limits, and waits again after one that loads', async () => {
        enrol(...['a1', 'a2', 'a3', 'a4'].map(id => ({ id, interval: '0' })));
        loadSpotifyData.mockImplementation(async (uri: string) => /a[12]$/.test(uri) ? Promise.reject(new RateLimitExceededError()) : albumData(uri));

        await syncAlbums(false);

        expect(loadSpotifyData.mock.calls.map(call => [call[0].slice(-2), call[3]])).toEqual([['a1', true], ['a2', false], ['a3', false], ['a4', true]]);
    });

    it('keeps the last lists when no album has synced yet', async () => {
        writeFileSync(join(dir, 'missing_albums_spotify.txt'), 'https://open.spotify.com/album/kept');
        loadSpotifyData.mockResolvedValue(null);

        await syncAlbums(false);

        expect(albumList()).toEqual(['kept']);
    });

    it('clears the state when no album is enrolled', async () => {
        enrol();
        saveState({ a1: stored(['a1'], Date.now() - DAY) });

        await syncAlbums(false);

        expect(readState()).toEqual({});
        expect(read('missing_albums_spotify.txt')).toBe('');
    });
});

describe('syncAlbums intervals', () => {
    it('keeps the error of an album that is not due until it syncs', async () => {
        enrol({ id: 'a1', interval: '7' });
        await syncAlbums(true);
        loadSpotifyData.mockResolvedValue(null);
        await syncAlbums(true);
        await syncAlbums(false);

        expect(JSON.parse(read('sync_log.json')).albums).toMatchObject([{ id: 'a1', error: expect.any(String) }]);
    });

    it('skips an album synced within its interval and keeps it on the lists', async () => {
        enrol({ id: 'a1', interval: '7' }, { id: 'a2', interval: '0' });
        saveState({ a1: stored(['a1old'], Date.now() - DAY) });

        await syncAlbums(false);

        expect(loadSpotifyData.mock.calls.map(([uri]) => uri)).toEqual(['spotify:album:a2']);
        expect(albumList()).toEqual(['a1old']);
    });

    it('syncs an album whose interval has passed and records when', async () => {
        enrol({ id: 'a1', interval: '7' });
        saveState({ a1: stored(['a1old'], Date.now() - 8 * DAY) });

        await syncAlbums(false);

        expect(albumList()).toEqual(['a1']);
        expect(readState().a1.synced_at).toBeGreaterThan(Date.now() - DAY);
    });

    it('syncs every album when forced, whatever its interval', async () => {
        enrol({ id: 'a1', interval: '7' });
        saveState({ a1: stored(['a1old'], Date.now() - DAY) });

        await syncAlbums(true);

        expect(albumList()).toEqual(['a1']);
    });
});
