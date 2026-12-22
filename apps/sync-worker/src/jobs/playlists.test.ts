import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const DAY = 24 * 60 * 60 * 1000;
// A Spotify id is 22 characters: a shorter one gets no Spotify link
const sp = (name: string) => name.padEnd(22, '0');
const tracks = [
    { id: sp('gone'), title: 'Gone', album: 'Album', album_id: 'al1', artists: ['Artist'] },
    { id: sp('unasked'), title: 'Unasked', album: 'Other', album_id: 'al2', artists: ['Artist'] }
];
const playlistTracks: Record<string, typeof tracks> = {
    'spotify:playlist:p1': tracks,
    'spotify:playlist:p2': [{ id: sp('fresh'), title: 'Fresh', album: 'New', album_id: 'al3', artists: ['Artist'] }]
};
const spotifyData = (uri: string) => ({ title: 'Playlist', image: '', tracks: playlistTracks[uri] ?? [] });

const { loadSpotifyData, plexTv, connection } = vi.hoisted(() => ({ loadSpotifyData: vi.fn(), plexTv: { get: vi.fn(), post: vi.fn() }, connection: { checked: false } }));
vi.mock('@spotify-to-plex/http-client/plexTvClient', () => ({ plexTvClient: plexTv }));

// The job finds its Plex connection only after the connection check has run
vi.mock('@spotify-to-plex/plex-config/functions/getSettings', () => ({ getSettings: async () => ({ uri: connection.checked ? 'http://plex.test:32400' : '', token: 'token', id: 'machine' }) }));
vi.mock('@spotify-to-plex/plex-helpers/utils/ensurePlexConnection', () => ({ ensurePlexConnection: vi.fn(async () => { connection.checked = true }) }));
vi.mock('@spotify-to-plex/music-search/functions/getMusicSearchConfig', () => ({ getMusicSearchConfig: async () => ({ searchApproaches: [{ id: 'normal' }] }) }));
vi.mock('@spotify-to-plex/http-client/AxiosRequest', () => ({ AxiosRequest: { get: vi.fn() } }));
vi.mock('../utils/loadSpotifyData', () => ({ loadSpotifyData }));
vi.mock('../utils/getCachedPlexTracks', () => ({ getCachedPlexTracks: async () => ({ result: [], add: vi.fn(), markChecked: vi.fn(), recheck: [], standIns: new Map() }) }));
vi.mock('../utils/matchByIsrc', () => ({ matchByIsrc: async (_config: unknown, results: unknown) => results }));
vi.mock('../utils/putPlexTracks', () => ({ putPlexPlaylist: vi.fn() }));
vi.mock('../utils/findMissingTidalTracks', () => ({ findMissingTidalTracks: async () => [] }));
// Plex has none of the tracks, and answered no query for "Unasked"
vi.mock('@spotify-to-plex/plex-music-search/functions/search', () => ({
    search: async (_config: unknown, items: { id: string; title: string; album: string }[]) => items.map(item => ({
        id: item.id, artist: 'Artist', title: item.title, album: item.album, result: [], ...(item.id == sp('unasked') ? { failed: true } : {})
    }))
}));

const { syncPlaylists } = await import('./playlists');
const { missingListsFor, writeMissingLists } = await import('../utils/missingLists');
const { putPlexPlaylist } = await import('../utils/putPlexTracks');
const { AxiosRequest } = await import('@spotify-to-plex/http-client/AxiosRequest');
const { ensurePlexConnection } = await import('@spotify-to-plex/plex-helpers/utils/ensurePlexConnection');

let dir: string;
const read = (file: string) => readFileSync(join(dir, file), 'utf8');
const enrol = (...playlists: { id: string; interval: string }[]) => {
    writeFileSync(join(dir, 'spotify_saved_items.json'), JSON.stringify(playlists.map(({ id, interval }) => (
        { type: 'spotify-playlist', id, title: id, uri: `spotify:playlist:${id}`, sync: true, sync_interval: interval }
    ))));
};
const saveState = (state: object) => { writeFileSync(join(dir, 'playlists_sync_state.json'), JSON.stringify(state)) };
const readState = () => JSON.parse(read('playlists_sync_state.json'));
// A playlist's state as an earlier run saved it, its lists built by the job's own missingListsFor
const stored = async (names: string[], syncedAt: number) => ({
    synced_at: syncedAt,
    missing: await missingListsFor(names.map(name => ({ id: sp(name), title: name, album: 'Old', album_id: 'al-old', artists: ['Artist'] })))
});
// The listed tracks by name, without the padding of their ids
const spotifyList = () => read('missing_tracks_spotify.txt')
    .split('\n')
    .map(line => line.split('/track/')[1]?.replace(/0+$/, ''));

beforeEach(() => {
    connection.checked = false;
    dir = mkdtempSync(join(tmpdir(), 'playlists-job-'));
    process.env.STORAGE_DIR = dir;
    enrol({ id: 'p1', interval: '0' });
    loadSpotifyData.mockReset().mockImplementation(async (uri: string) => spotifyData(uri));
    vi.spyOn(console, 'log').mockImplementation(() => { /* expected */ });
});

afterEach(() => { rmSync(dir, { recursive: true, force: true }) });

describe('syncPlaylists missing lists', () => {
    it('still rewrites the lists when Plex could not search one track', async () => {
        await syncPlaylists(false);

        expect(existsSync(join(dir, 'missing_tracks_spotify.txt'))).toBe(true);
        expect(read('missing_tracks_spotify.txt')).toBe(`https://open.spotify.com/track/${sp('gone')}`);
        expect(JSON.parse(read('missing_tracks_lidarr.json'))).toEqual([{ artist_name: 'Artist', album_name: 'Album', spotify_album_id: 'al1' }]);
    });

    it('keeps an unsearched track in the lists when the last run had it missing', async () => {
        // The last run's lists, as it wrote them
        writeMissingLists('track', await missingListsFor(['unasked', 'fixed'].map(name => ({ id: sp(name), title: name, album: 'Other', album_id: 'al2', artists: ['Artist'] }))));

        await syncPlaylists(false);

        expect(spotifyList()).toEqual(['gone', 'unasked']);
        expect(JSON.parse(read('missing_tracks_slskd.json')).map((track: { spotify_id: string }) => track.spotify_id)).toEqual([sp('gone'), sp('unasked')]);
    });

    it('keeps the missing tracks of a playlist that could not load, and still rewrites the lists', async () => {
        const p2 = await stored(['old'], Date.now() - DAY);
        enrol({ id: 'p1', interval: '0' }, { id: 'p2', interval: '0' });
        saveState({ p2 });
        loadSpotifyData.mockImplementation(async (uri: string) => uri.endsWith('p2') ? null : spotifyData(uri));

        await syncPlaylists(false);

        expect(spotifyList()).toEqual(['gone', 'old']);
        expect(readState().p2).toEqual(p2);
    });

    it('keeps the last lists when no playlist has synced yet', async () => {
        writeFileSync(join(dir, 'missing_tracks_spotify.txt'), 'https://open.spotify.com/track/kept');
        loadSpotifyData.mockResolvedValue(null);

        await syncPlaylists(false);

        expect(spotifyList()).toEqual(['kept']);
    });

    it('drops a playlist no longer enrolled from the lists and the state', async () => {
        saveState({ removed: await stored(['stale'], Date.now() - DAY) });

        await syncPlaylists(false);

        expect(spotifyList()).toEqual(['gone']);
        expect(Object.keys(readState())).toEqual(['p1']);
    });

    it('clears the state when no playlist is enrolled', async () => {
        enrol();
        saveState({ p1: await stored(['old'], Date.now() - DAY) });

        await syncPlaylists(false);

        expect(readState()).toEqual({});
        expect(read('missing_tracks_spotify.txt')).toBe('');
    });
});

describe('syncPlaylists connection check', () => {
    it('writes nothing to Plex when the connection check stops the sync', async () => {
        vi.mocked(putPlexPlaylist).mockClear();
        vi.mocked(ensurePlexConnection).mockRejectedValueOnce(new Error('Another Plex server answers at http://plex.test:32400'));

        await expect(syncPlaylists(false)).rejects.toThrow('Another Plex server answers at http://plex.test:32400');

        expect(putPlexPlaylist).not.toHaveBeenCalled();
    });
});

describe('syncPlaylists intervals', () => {
    it('skips a playlist synced within its interval and keeps its missing tracks in the lists', async () => {
        enrol({ id: 'p1', interval: '0' }, { id: 'p2', interval: '7' });
        saveState({ p2: await stored(['old'], Date.now() - DAY) });

        await syncPlaylists(false);

        expect(loadSpotifyData.mock.calls.map(([uri]) => uri)).toEqual(['spotify:playlist:p1']);
        expect(spotifyList()).toEqual(['gone', 'old']);
    });

    it('syncs a playlist whose interval has passed and records when', async () => {
        enrol({ id: 'p1', interval: '0' }, { id: 'p2', interval: '7' });
        saveState({ p2: await stored(['old'], Date.now() - 8 * DAY) });

        await syncPlaylists(false);

        expect(spotifyList()).toEqual(['gone', 'fresh']);
        expect(readState().p2.synced_at).toBeGreaterThan(Date.now() - DAY);
    });

    it('syncs every playlist when forced, whatever its interval', async () => {
        enrol({ id: 'p2', interval: '7' });
        saveState({ p2: await stored(['old'], Date.now() - DAY) });

        await syncPlaylists(true);

        expect(spotifyList()).toEqual(['fresh']);
    });
});

describe('syncPlaylists Plex Home user', () => {
    const enrolFor = (user: string) => {
        writeFileSync(join(dir, 'spotify_saved_items.json'), JSON.stringify([
            { type: 'spotify-playlist', id: 'p1', title: 'p1', uri: 'spotify:playlist:p1', sync: true, sync_interval: '0', user }
        ]));
        writeFileSync(join(dir, 'spotify.json'), JSON.stringify([{ user: { id: user, name: 'Faye', plex_home_user: { uuid: `uuid-${user}`, title: 'Faye' } } }]));
    };

    beforeEach(() => {
        vi.mocked(putPlexPlaylist).mockReset();
        plexTv.post.mockReset().mockResolvedValue({ data: { authToken: 'faye-account' } });
        plexTv.get.mockReset().mockResolvedValue({ data: [{ clientIdentifier: 'machine', accessToken: 'faye-server' }] });
    });

    it("writes the playlist of a Spotify user with a Plex Home user as that user", async () => {
        enrolFor('faye-1');

        await syncPlaylists(false);

        expect(putPlexPlaylist).toHaveBeenCalledTimes(1);
        expect(vi.mocked(putPlexPlaylist).mock.calls[0]?.[0]).toEqual({ id: 'machine', uri: 'http://plex.test:32400', token: 'faye-server', homeUser: 'uuid-faye-1' });
    });

    it('fetches a fresh token and writes once more when Plex rejects the cached one', async () => {
        enrolFor('faye-3');
        plexTv.get.mockResolvedValueOnce({ data: [{ clientIdentifier: 'machine', accessToken: 'stale-server' }] });
        vi.mocked(putPlexPlaylist).mockRejectedValueOnce(Object.assign(new Error('Unauthorized'), { response: { status: 401 } }));

        await syncPlaylists(false);

        expect(vi.mocked(putPlexPlaylist).mock.calls.map(call => call[0].token)).toEqual(['stale-server', 'faye-server']);
    });

    // Its first run stored the playlist it created before Plex rejected the token
    it('updates the playlist the rejected run created, rather than creating a second', async () => {
        enrolFor('faye-4');
        plexTv.get.mockResolvedValueOnce({ data: [{ clientIdentifier: 'machine', accessToken: 'stale-server' }] });
        vi.mocked(AxiosRequest.get).mockResolvedValue({ data: { MediaContainer: { size: 1, Metadata: [{ ratingKey: '900', title: 'p1' }] } } } as never);
        vi.mocked(putPlexPlaylist).mockImplementationOnce(async () => {
            writeFileSync(join(dir, 'playlists.json'), JSON.stringify({ data: [{ type: 'playlist', id: 'p1', plex: '900' }] }));
            throw Object.assign(new Error('Unauthorized'), { response: { status: 401 } });
        });

        await syncPlaylists(false);

        const [first, retry] = vi.mocked(putPlexPlaylist).mock.calls;
        expect(first?.[2]).toBeUndefined();
        expect(retry?.[2]?.ratingKey).toBe('900');
    });

    // The owner's account would get a copy the Home user never sees
    it("writes nothing when plex.tv can't give the Home user's token", async () => {
        enrolFor('faye-2');
        plexTv.post.mockRejectedValue(new Error('plex.tv down'));
        vi.spyOn(console, 'error').mockImplementation(() => { /* expected */ });

        await syncPlaylists(false);

        expect(putPlexPlaylist).not.toHaveBeenCalled();
    });
});
