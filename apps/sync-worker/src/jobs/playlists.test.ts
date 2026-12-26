import axios, { AxiosError, type AxiosResponse } from 'axios';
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

const { loadSpotifyData, cachedLinks, standIns, plexTv, connection } = vi.hoisted(() => ({ loadSpotifyData: vi.fn(), cachedLinks: [] as object[], standIns: [] as [string, string][], plexTv: { get: vi.fn(), post: vi.fn() }, connection: { checked: false } }));
vi.mock('@spotify-to-plex/http-client/plexTvClient', () => ({ plexTvClient: plexTv }));

// The job finds its Plex connection only after the connection check has run
vi.mock('@spotify-to-plex/plex-config/functions/getSettings', () => ({ getSettings: async () => ({ uri: connection.checked ? 'http://plex.test:32400' : '', token: 'token', id: 'machine' }) }));
vi.mock('@spotify-to-plex/plex-helpers/utils/ensurePlexConnection', () => ({ ensurePlexConnection: vi.fn(async () => { connection.checked = true }) }));
vi.mock('@spotify-to-plex/music-search/functions/getMusicSearchConfig', () => ({ getMusicSearchConfig: async () => ({ searchApproaches: [{ id: 'normal' }] }) }));
vi.mock('@spotify-to-plex/http-client/AxiosRequest', () => ({ AxiosRequest: { get: vi.fn() } }));
vi.mock('@/helpers/errors/generateError', async () => import('../../../web/src/helpers/errors/generateError'));
vi.mock('../utils/loadSpotifyData', () => ({ loadSpotifyData }));
vi.mock('../utils/getCachedPlexTracks', () => ({ getCachedPlexTracks: async () => ({ result: cachedLinks, add: vi.fn(), markChecked: vi.fn(), recheck: [], standIns: new Map(standIns) }) }));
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
const { missingListsFor } = await import('../utils/missingLists');
const { putPlexPlaylist } = await import('../utils/putPlexTracks');
const { AxiosRequest } = await import('@spotify-to-plex/http-client/AxiosRequest');
const { ensurePlexConnection } = await import('@spotify-to-plex/plex-helpers/utils/ensurePlexConnection');

let dir: string;
const read = (file: string) => readFileSync(join(dir, file), 'utf8');
const enrol = (...playlists: { id: string; interval: string; uri?: string }[]) => {
    writeFileSync(join(dir, 'spotify_saved_items.json'), JSON.stringify(playlists.map(({ id, interval, uri }) => (
        { type: 'spotify-playlist', id, title: id, uri: uri ?? `spotify:playlist:${id}`, sync: true, sync_interval: interval }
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
    cachedLinks.length = 0;
    standIns.length = 0;
    dir = mkdtempSync(join(tmpdir(), 'playlists-job-'));
    process.env.STORAGE_DIR = dir;
    enrol({ id: 'p1', interval: '0' });
    loadSpotifyData.mockReset().mockImplementation(async (uri: string) => spotifyData(uri));
    vi.spyOn(console, 'log').mockImplementation(() => { /* expected */ });
});

afterEach(() => {
    vi.useRealTimers();
    rmSync(dir, { recursive: true, force: true });
});

describe('syncPlaylists missing lists', () => {
    it('still rewrites the lists when Plex could not search one track', async () => {
        await syncPlaylists(false);

        expect(existsSync(join(dir, 'missing_tracks_spotify.txt'))).toBe(true);
        expect(read('missing_tracks_spotify.txt')).toBe(`https://open.spotify.com/track/${sp('gone')}`);
        expect(JSON.parse(read('missing_tracks_lidarr.json'))).toEqual([{ artist_name: 'Artist', album_name: 'Album', spotify_album_id: 'al1' }]);
    });

    it('counts every listing of a song, those Plex has, and drops the counts when the next sync fails', async () => {
        const [gone, unasked] = tracks;
        const [inPlex] = playlistTracks['spotify:playlist:p2'] ?? [];
        cachedLinks.push({ id: sp('fresh'), title: 'Fresh', artist: 'Artist', album: 'New', result: [{ id: '/library/metadata/1' }] });
        loadSpotifyData.mockResolvedValue({ title: 'Playlist', image: '', tracks: [gone, inPlex, unasked, inPlex, gone] });
        const logged = () => JSON.parse(read('sync_log.json')).playlists[0];

        await syncPlaylists(false);
        expect(readState().p1).toMatchObject({ songs: 5, found: 2 });
        expect(logged()).toMatchObject({ songs: 5, found: 2 });

        loadSpotifyData.mockResolvedValue(null);
        await syncPlaylists(false);
        expect(readState().p1).toMatchObject({ songs: 5, found: 2 });
        expect(logged().error).toBeTruthy();
        expect(logged()).not.toHaveProperty('songs');
        expect(logged()).not.toHaveProperty('found');
    });

    it('counts a song that keeps its saved match while Plex does not answer', async () => {
        standIns.push([sp('unasked'), '/library/metadata/2']);

        await syncPlaylists(false);
        expect(readState().p1).toMatchObject({ songs: 2, found: 1 });
    });

    it('keeps an unsearched track in the lists when the last sync had it missing', async () => {
        saveState({ p1: await stored(['unasked', 'fixed'], Date.now() - DAY) });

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

    it('keeps the album of a song still missing for Lidarr when Spotify gives no albums, sync after sync', async () => {
        const [id, albumId] = [sp('gone'), sp('album')];
        const last = await missingListsFor([{ id, title: 'Gone', album: 'Album (Deluxe)', album_id: albumId, album_artist: 'Artist, Band', artists: ['Artist'] }]);
        saveState({ p1: { synced_at: Date.now() - DAY, missing: last } });
        loadSpotifyData.mockResolvedValue({ title: 'Playlist', image: '', tracks: [{ id, title: 'Gone', album: 'Album', album_id: 'unknown', artists: ['Artist'] }] });

        for (const run of ['first', 'second']) {
            await syncPlaylists(true);

            expect(JSON.parse(read('missing_tracks_lidarr.json')), run).toEqual([{ artist_name: 'Artist, Band', album_name: 'Album (Deluxe)', spotify_album_id: albumId }]);
            expect(readState().p1.missing, run).toEqual(last);
        }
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

describe('syncPlaylists log', () => {
    const logged = () => JSON.parse(read('sync_log.json')).playlists.map(({ id, error }: { id: string; error?: string }) => ({ id, error }));

    it('names a playlist renamed since its last sync by its new name', async () => {
        await syncPlaylists(true);
        writeFileSync(join(dir, 'spotify_saved_items.json'), read('spotify_saved_items.json').replace('"title":"p1"', '"title":"Renamed"'));
        await syncPlaylists(true);

        expect(JSON.parse(read('sync_log.json')).playlists.map((log: { title: string }) => log.title)).toEqual(['Renamed']);
    });

    it('keeps the error of a playlist that is not due until it syncs, and drops the entry of one no longer enrolled', async () => {
        enrol({ id: 'p1', interval: '7' }, { id: 'p2', interval: '7' });
        await syncPlaylists(true);
        loadSpotifyData.mockResolvedValue(null);
        await syncPlaylists(true);
        const error = 'Spotify data could not be loaded';
        expect(logged()).toEqual([{ id: 'p1', error }, { id: 'p2', error }]);

        enrol({ id: 'p1', interval: '7' });
        await syncPlaylists(false);
        expect(logged()).toEqual([{ id: 'p1', error }]);

        loadSpotifyData.mockImplementation(async (uri: string) => spotifyData(uri));
        await syncPlaylists(true);
        expect(logged()).toEqual([{ id: 'p1', error: undefined }]);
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

describe('syncPlaylists with an Apple Music playlist', () => {
    const APPLE = 'pl.u-AbCd3fGh1Jk';
    // A one-track playlist's page as music.apple.com serves it, cut to the fields the reader takes; the loader runs for real
    const page = (rest = {}) => ({ data: `<script id="serialized-server-data">${JSON.stringify({ data: [{ data: { ...rest, sections: [
        { itemKind: 'containerDetailHeaderLockup', items: [{ title: 'Dinner Mix', trackCount: 1 }] },
        { itemKind: 'trackLockup', items: [{ title: 'Housewife', artistName: 'Tate McRae', contentDescriptor: { kind: 'song', identifiers: { storeAdamID: '6822497774' } } }] }
    ] } }] })}</script>` });

    // What the Playlists page reads of the files this job writes
    async function lastSyncs() {
        const { default: handler } = await import('../../../web/pages/api/saved-items/last-sync');
        let answer: unknown;
        const res = { status: () => res, json: (body: unknown) => { answer = body }, setHeader: () => res, end: () => res };
        await handler({ method: 'GET', url: '/api/saved-items/last-sync', headers: {}, query: {} } as never, res as never);

        return answer;
    }

    it('syncs the listed tracks of a longer playlist and logs how many the page lists, until it lists them all', async () => {
        // One time for the log and the state: a millisecond between them changes what the page shows
        vi.useFakeTimers({ toFake: ['Date'] });
        const appleMusic = vi.spyOn(axios, 'get').mockResolvedValue(page({ nextIntent: { $kind: 'PlaylistPaginationIntent' } }));
        enrol({ id: APPLE, interval: '0', uri: `applemusic:playlist:us:${APPLE}` });
        const logged = () => JSON.parse(read('sync_log.json')).playlists.map(({ error, first_tracks: firstTracks }: { error?: string; first_tracks?: number }) => ({ error, firstTracks }));

        await syncPlaylists(false);
        expect(logged()).toEqual([{ error: undefined, firstTracks: 1 }]);
        expect(readState()[APPLE].first_tracks).toBe(1);
        expect(JSON.parse(read('missing_tracks_slskd.json'))).toMatchObject([{ spotify_id: '6822497774', track_name: 'Housewife' }]);

        appleMusic.mockRejectedValue(new Error('no answer'));
        const synced = readState()[APPLE].synced_at;
        expect(await lastSyncs()).toEqual({ [APPLE]: { synced_at: synced, first_tracks: 1, songs: 1, found: 0 } });
        await syncPlaylists(false);
        expect(await lastSyncs()).toEqual({ [APPLE]: { synced_at: synced, first_tracks: 1, songs: 1, found: 0, error: expect.stringContaining('Apple Music could not be read'), failed_at: expect.any(Number) } });

        appleMusic.mockResolvedValue(page());
        await syncPlaylists(false);
        expect(logged()).toEqual([{ error: undefined, firstTracks: undefined }]);
        expect(readState()[APPLE].first_tracks).toBeUndefined();
        appleMusic.mockRestore();
    });

    it('drops the count of the sync before when the page cannot be read', async () => {
        const appleMusic = vi.spyOn(axios, 'get').mockResolvedValue(page({ nextIntent: { $kind: 'PlaylistPaginationIntent' } }));
        enrol({ id: APPLE, interval: '0', uri: `applemusic:playlist:us:${APPLE}` });
        await syncPlaylists(false);

        appleMusic.mockRejectedValue(new Error('down'));
        await syncPlaylists(false);

        const [entry] = JSON.parse(read('sync_log.json')).playlists;
        expect(entry.error).toBeTruthy();
        expect(entry.first_tracks).toBeUndefined();
        appleMusic.mockRestore();
    });
});

describe('syncPlaylists with a ListenBrainz playlist', () => {
    const LB = '7f3d1c2a-9b4e-4c1d-8a6f-2e5b9c0d4a71';
    const RECORDING = '863dd3b3-c525-427c-a0fb-faa75b1dde37';
    const RELEASE = '1637ac31-0dde-4552-8701-269d5d6730e1';
    const listenBrainzItem = { id: LB, interval: '0', uri: `listenbrainz:playlist:${LB}` };
    // One track as api.listenbrainz.org answers it; the loader runs for real, on faked requests
    const answer = { data: { playlist: { creator: 'listener', title: 'Road Mix', track: [{
        album: 'Sempiternal', creator: 'Bring Me the Horizon', duration: 227_552, title: 'Can You Feel My Heart',
        extension: { 'https://musicbrainz.org/doc/jspf#track': { additional_metadata: { artists: [{ artist_credit_name: 'Bring Me the Horizon' }], caa_id: 6_991_166_746, caa_release_mbid: RELEASE } } },
        identifier: [`https://musicbrainz.org/recording/${RECORDING}`]
    }] } } };
    // The recording's own release as ListenBrainz's metadata answers it, with the rest of the answer left out
    const ownRelease = { data: { [RECORDING]: { recording: { name: 'Can You Feel My Heart' }, release: { album_artist_name: 'Bring Me the Horizon', caa_id: 6_991_166_746, caa_release_mbid: RELEASE, mbid: RELEASE, name: 'Sempiternal', year: 2013 } } } };
    let listenBrainz: ReturnType<typeof vi.spyOn<typeof axios, 'get'>>;
    let metadata: ReturnType<typeof vi.spyOn<typeof axios, 'post'>>;

    beforeEach(() => {
        vi.mocked(putPlexPlaylist).mockReset();
        listenBrainz = vi.spyOn(axios, 'get').mockRejectedValue(new Error('no answer set for this request'));
        metadata = vi.spyOn(axios, 'post').mockRejectedValue(new Error('no answer set for this request'));
    });

    afterEach(() => {
        listenBrainz.mockRestore();
        metadata.mockRestore();
    });

    it('syncs it without asking Spotify, and lists its missing track under its MusicBrainz ids', async () => {
        enrol(listenBrainzItem);
        listenBrainz.mockResolvedValue(answer);
        metadata.mockResolvedValue(ownRelease);

        await syncPlaylists(false);

        expect(loadSpotifyData).not.toHaveBeenCalled();
        expect(vi.mocked(putPlexPlaylist).mock.calls[0]?.slice(4)).toEqual([LB, `https://coverartarchive.org/release/${RELEASE}/6991166746-500.jpg`]);
        expect(JSON.parse(read('missing_tracks_slskd.json'))).toEqual([
            { spotify_id: RECORDING, artist_name: 'Bring Me the Horizon', track_name: 'Can You Feel My Heart', album_name: 'Sempiternal', spotify_album_id: RELEASE, duration_ms: 227_552 }
        ]);
        expect(JSON.parse(read('missing_tracks_lidarr.json'))).toEqual([{ artist_name: 'Bring Me the Horizon', album_name: 'Sempiternal', spotify_album_id: RELEASE }]);
        expect(read('missing_tracks_spotify.txt')).toBe('');
    });

    it('keeps its last sync when ListenBrainz cannot be read, logs why, and syncs the next playlist', async () => {
        const last = { synced_at: Date.now() - DAY, missing: await missingListsFor([{ id: RECORDING, title: 'Can You Feel My Heart', album: 'Sempiternal', album_id: RELEASE, artists: ['Bring Me the Horizon'] }]) };
        enrol(listenBrainzItem, { id: 'p1', interval: '0' });
        saveState({ [LB]: last });
        listenBrainz.mockRejectedValue(new AxiosError('Request failed with status code 503', 'ERR_BAD_RESPONSE', undefined, undefined, { status: 503 } as AxiosResponse));

        await syncPlaylists(false);

        const log = JSON.parse(read('sync_log.json')).playlists.find((item: { id: string }) => item.id === LB);
        expect(log.error).toBe(`ListenBrainz could not be read for playlist ${LB}: HTTP 503`);
        expect(vi.mocked(putPlexPlaylist).mock.calls.map(call => call[1])).toEqual(['p1']);
        expect(readState()[LB]).toEqual(last);
        expect(JSON.parse(read('missing_tracks_slskd.json')).map((track: { spotify_id: string }) => track.spotify_id)).toEqual([RECORDING, sp('gone')]);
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
