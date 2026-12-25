import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import axios from 'axios';

// Only HTTP is faked: storage, the MusicBrainz cache and the unmapped list are the real ones
vi.mock('axios', () => ({
    default: { get: vi.fn(), put: vi.fn(), post: vi.fn(), isAxiosError: (error: { isAxiosError?: boolean }) => error?.isAxiosError === true }
}));
const getMock = axios.get as unknown as Mock;
const postMock = axios.post as unknown as Mock;
const putMock = axios.put as unknown as Mock;

const { syncLidarr } = await import('./lidarr');
const { clearUnmapped, recordUnmapped, setUnmappedDismissed, updateUnmappedAlbums } = await import('@spotify-to-plex/shared-utils/lidarr/unmappedAlbums');
const { RELEASE_NOT_LISTED_MESSAGE } = await import('@spotify-to-plex/shared-utils/lidarr/monitorAndSearchAlbum');

const W = '4aawyAB9vmqN3uQ7FjRGTy';
const X = '72PfrevnGAsfQXknMYKGVu';
let dir: string;

const listed = (id: string, name: string) => ({ spotify_album_id: id, artist_name: 'Artist', album_name: name, first_seen: 1, last_checked: 1, attempts: 1, stage: 'lidarr' });
const readList = () => JSON.parse(readFileSync(join(dir, 'lidarr_unmapped_albums.json'), 'utf8'));

// The web process writes the list while the job is looking up X, after the job has dealt with W
const duringLookupOfX = (webWrite: () => void) => {
    getMock.mockImplementation(async (url: string) => {
        if (url.includes(`rg-${X}`))
            webWrite();

        return { data: [] };
    });
};

describe('syncLidarr and the "Not in MusicBrainz" list', () => {
    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'lidarr-job-'));
        process.env.STORAGE_DIR = dir;
        process.env.LIDARR_API_KEY = 'key';
        writeFileSync(join(dir, 'lidarr.json'), JSON.stringify({ enabled: true, url: 'http://lidarr.test', root_folder_path: '/m', quality_profile_id: 1, metadata_profile_id: 1, auto_sync: true }));
        writeFileSync(join(dir, 'missing_albums_lidarr.json'), JSON.stringify([
            { artist_name: 'Artist', album_name: 'W', spotify_album_id: W },
            { artist_name: 'Artist', album_name: 'X', spotify_album_id: X }
        ]));
        // Both already mapped, so the job asks Lidarr straight away; its metadata has neither yet
        writeFileSync(join(dir, 'album_musicbrainz_links.json'), JSON.stringify([W, X].map(id => (
            { spotify_album_id: id, musicbrainz_release_group_id: `rg-${id}`, musicbrainz_artist_id: 'ar', musicbrainz_release_id: null, cached_at: Date.now() }
        ))));
        writeFileSync(join(dir, 'lidarr_unmapped_albums.json'), JSON.stringify({ [W]: listed(W, 'W'), [X]: listed(X, 'X') }));
        getMock.mockReset();
        postMock.mockReset();
        vi.spyOn(console, 'log').mockImplementation(() => { /* expected */ });
    });

    afterEach(() => {
        rmSync(dir, { recursive: true, force: true });
        vi.restoreAllMocks();
    });

    it('keeps a dismissal made while the job runs', async () => {
        duringLookupOfX(() => updateUnmappedAlbums(list => setUnmappedDismissed(list, W, true)));

        await syncLidarr();

        expect(readList()[W]).toMatchObject({ dismissed: true, stage: 'lidarr', attempts: 2 });
    }, 20_000);

    it('does not bring back an album a manual send cleared while the job runs', async () => {
        duringLookupOfX(() => updateUnmappedAlbums(list => clearUnmapped(list, W)));

        await syncLidarr();

        expect(readList()[W]).toBeUndefined();
        expect(readList()[X]).toMatchObject({ attempts: 2 });
    }, 20_000);

    // A song of each is missing: one from the albums job's list, one from a playlist's
    it('looks up and logs each of two albums that share their names, also within one millisecond', async () => {
        vi.spyOn(Date, 'now').mockReturnValue(Date.now());
        writeFileSync(join(dir, 'missing_albums_lidarr.json'), JSON.stringify([{ artist_name: 'Artist', album_name: 'Artist', spotify_album_id: W }]));
        writeFileSync(join(dir, 'missing_tracks_lidarr.json'), JSON.stringify([W, X].map(id => ({ artist_name: 'Artist', album_name: 'Artist', spotify_album_id: id }))));
        getMock.mockResolvedValue({ data: [] });

        await syncLidarr();

        const lookups = getMock.mock.calls.map(([url]) => /rg-\w+/.exec(String(url))?.[0]);
        expect(lookups).toEqual([`rg-${W}`, `rg-${X}`]);
        const logged = Object.values(JSON.parse(readFileSync(join(dir, 'lidarr_sync_log.json'), 'utf8')) as Record<string, { spotify_album_id: string }>);
        expect(logged.map(album => album.spotify_album_id)).toEqual([W, X]);
    }, 20_000);

    // A new artist's first scan keeps only the albums its first add named: that add must name both
    it("names every album of a new artist that the run sends in each add", async () => {
        const adds: { artist: { addOptions: { albumsToMonitor: string[] } } }[] = [];
        getMock.mockImplementation(async (url: string) => {
            const rg = /lidarr:(rg-\w+)/.exec(url)?.[1] ?? new URL(url).searchParams.get('foreignAlbumId');
            if (url.includes('/album/lookup'))
                return { data: [{ id: 0, foreignAlbumId: rg, title: rg, releases: [{ foreignReleaseId: `rel-${rg}` }], artist: { foreignArtistId: 'ar-new', artistName: 'Artist' } }] };

            return { data: [{ id: 1, foreignAlbumId: rg, title: rg, monitored: true, artistId: 1, anyReleaseOk: true, releases: [{ id: 1, foreignReleaseId: `rel-${rg}`, monitored: true }], statistics: { trackFileCount: 0, totalTrackCount: 1 } }] };
        });
        postMock.mockImplementation(async (url: string, body: (typeof adds)[number]) => {
            if (url.endsWith('/api/v1/album'))
                adds.push(body);

            return { data: {} };
        });

        await syncLidarr();

        expect(adds.map(body => body.artist.addOptions.albumsToMonitor)).toEqual([[`rg-${W}`, `rg-${X}`], [`rg-${X}`, `rg-${W}`]]);
    }, 20_000);

    // Its pin monitors that group; named in a list, the first scan would monitor it with any release allowed
    it("names a release no other will do for in no add, and its own add names none", async () => {
        writeFileSync(join(dir, 'album_musicbrainz_links.json'), JSON.stringify([
            { spotify_album_id: W, musicbrainz_release_group_id: `rg-${W}`, musicbrainz_artist_id: 'ar', musicbrainz_release_id: `rel-rg-${W}`, musicbrainz_release_required: true, cached_at: Date.now() },
            { spotify_album_id: X, musicbrainz_release_group_id: `rg-${X}`, musicbrainz_artist_id: 'ar', musicbrainz_release_id: null, cached_at: Date.now() }
        ]));
        const adds: { foreignAlbumId: string; monitored: boolean; artist: { addOptions: { monitor: string; albumsToMonitor: string[] } } }[] = [];
        getMock.mockImplementation(async (url: string) => {
            const rg = /lidarr:(rg-\w+)/.exec(url)?.[1] ?? new URL(url).searchParams.get('foreignAlbumId');
            if (url.includes('/album/lookup'))
                return { data: [{ id: 0, foreignAlbumId: rg, title: rg, releases: [{ foreignReleaseId: `rel-${rg}` }], artist: { foreignArtistId: 'ar-new', artistName: 'Artist' } }] };

            return { data: [{ id: 1, foreignAlbumId: rg, title: rg, monitored: false, artistId: 1, anyReleaseOk: true, releases: [{ id: 1, foreignReleaseId: `rel-${rg}`, title: rg, monitored: true }], statistics: { trackFileCount: 0, totalTrackCount: 1 } }] };
        });
        postMock.mockImplementation(async (url: string, body: (typeof adds)[number]) => {
            if (url.endsWith('/api/v1/album'))
                adds.push(body);

            return { data: {} };
        });

        await syncLidarr();

        expect(adds.map(({ foreignAlbumId, monitored, artist }) => ({ ...artist.addOptions, foreignAlbumId, albumMonitored: monitored }))).toEqual([
            expect.objectContaining({ foreignAlbumId: `rg-${W}`, albumMonitored: false, monitor: 'unknown', albumsToMonitor: [] }),
            expect.objectContaining({ foreignAlbumId: `rg-${X}`, albumMonitored: true, monitor: 'all', albumsToMonitor: [`rg-${X}`] })
        ]);
    }, 20_000);
});

// MusicBrainz files the remix single as a release in the original single's group; both are on the missing list
describe('syncLidarr with an original and its remix in one release group', () => {
    const ORIGINAL = '1aawyAB9vmqN3uQ7FjRGTy';
    const REMIX = '2aawyAB9vmqN3uQ7FjRGTy';
    const releases = [{ id: 1, foreignReleaseId: 'rel-original', title: 'Cola', monitored: true }, { id: 2, foreignReleaseId: 'rel-remix', title: 'Cola (Robin Schulz remix)', monitored: false }];
    const logged = () => Object.values(JSON.parse(readFileSync(join(dir, 'lidarr_sync_log.json'), 'utf8')) as Record<string, { album_name: string; status: string; error?: string }>);
    let album: { anyReleaseOk: boolean; releases: typeof releases };
    let searches: number;

    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'lidarr-job-'));
        process.env.STORAGE_DIR = dir;
        process.env.LIDARR_API_KEY = 'key';
        writeFileSync(join(dir, 'lidarr.json'), JSON.stringify({ enabled: true, url: 'http://lidarr.test', root_folder_path: '/m', quality_profile_id: 1, metadata_profile_id: 1, auto_sync: true }));
        // The original comes first on the list
        writeFileSync(join(dir, 'missing_albums_lidarr.json'), JSON.stringify([
            { artist_name: 'CAMELPHAT', album_name: 'Cola', spotify_album_id: ORIGINAL },
            { artist_name: 'CAMELPHAT', album_name: 'Cola (Robin Schulz Remix)', spotify_album_id: REMIX }
        ]));
        writeFileSync(join(dir, 'album_musicbrainz_links.json'), JSON.stringify([
            { spotify_album_id: ORIGINAL, musicbrainz_release_group_id: 'rg-cola', musicbrainz_artist_id: 'ar', musicbrainz_release_id: null, musicbrainz_release_required: false, cached_at: Date.now() },
            { spotify_album_id: REMIX, musicbrainz_release_group_id: 'rg-cola', musicbrainz_artist_id: 'ar', musicbrainz_release_id: 'rel-remix', musicbrainz_release_required: true, cached_at: Date.now() }
        ]));
        album = { anyReleaseOk: true, releases: structuredClone(releases) };
        searches = 0;
        const lidarrAlbum = () => ({ id: 1, foreignAlbumId: 'rg-cola', title: 'Cola', monitored: true, artistId: 1, ...structuredClone(album), statistics: { trackFileCount: 0, totalTrackCount: 1 } });
        getMock.mockReset();
        getMock.mockImplementation(async (url: string) => ({ data: [url.includes('/album/lookup') ? { ...lidarrAlbum(), artist: { foreignArtistId: 'ar', artistName: 'CAMELPHAT' } } : lidarrAlbum()] }));
        putMock.mockReset();
        putMock.mockImplementation(async (_url: string, body: typeof album) => {
            album = { anyReleaseOk: body.anyReleaseOk, releases: structuredClone(body.releases) };

            return { data: {} };
        });
        postMock.mockReset();
        postMock.mockImplementation(async (_url: string, body: { name?: string }) => {
            searches += body?.name === 'AlbumSearch' ? 1 : 0;

            return { data: {} };
        });
        vi.spyOn(console, 'log').mockImplementation(() => { /* expected */ });
    });

    afterEach(() => {
        rmSync(dir, { recursive: true, force: true });
        vi.restoreAllMocks();
    });

    // Searched first with any release allowed, the original's download would no longer fit the remix's pin
    it('pins and searches the remix, and does not search the original', async () => {
        await syncLidarr();

        expect(album.anyReleaseOk).toBe(false);
        expect(album.releases.find(release => release.monitored)?.foreignReleaseId).toBe('rel-remix');
        expect(searches).toBe(1);
        // In the order sent: the remix first
        expect(logged().map(({ album_name, status, error }) => ({ album_name, status, error }))).toEqual([
            { album_name: 'Cola (Robin Schulz Remix)', status: 'success', error: "Album already monitored, the wanted release selected, search triggered" },
            { album_name: 'Cola', status: 'error', error: 'Lidarr\'s album "Cola" is set to its release "Cola (Robin Schulz remix)" and holds one release per album, so this one was not searched' }
        ]);
        const list = JSON.parse(readFileSync(join(dir, 'lidarr_unmapped_albums.json'), 'utf8'));
        expect(Object.keys(list)).toEqual([ORIGINAL]);
        expect(list[ORIGINAL]).toMatchObject({ stage: 'shared_album', held_release: 'Cola (Robin Schulz remix)', musicbrainz_release_group_id: 'rg-cola' });
    }, 20_000);

    // MusicBrainz may have moved the remix to a group of its own since it was cached
    it("asks MusicBrainz which group holds the remix's release when Lidarr's album does not list it", async () => {
        album.releases = album.releases.filter(release => release.foreignReleaseId !== 'rel-remix');
        const lidarrGet = getMock.getMockImplementation();
        const moved = { id: 'rel-remix', title: 'Cola (Robin Schulz remix)', status: 'Official', 'release-group': { id: 'rg-remix', title: 'Cola (Robin Schulz remix)' }, 'artist-credit': [{ artist: { id: 'ar' } }] };
        getMock.mockImplementation(async (url: string) => (url.includes('musicbrainz.org/ws/2/release/rel-remix') ? { data: moved } : lidarrGet?.(url)));

        await syncLidarr();

        expect(logged().find(({ album_name }) => album_name === 'Cola (Robin Schulz Remix)')).toMatchObject({ status: 'not_found', error: RELEASE_NOT_LISTED_MESSAGE });
        const cached = JSON.parse(readFileSync(join(dir, 'album_musicbrainz_links.json'), 'utf8')) as { spotify_album_id: string }[];
        const remix = cached.find(({ spotify_album_id }) => spotify_album_id === REMIX);
        expect(remix).toMatchObject({ musicbrainz_release_group_id: 'rg-remix', musicbrainz_release_id: 'rel-remix', musicbrainz_release_required: false });
        expect(JSON.parse(readFileSync(join(dir, 'lidarr_unmapped_albums.json'), 'utf8'))[REMIX]).toMatchObject({ stage: 'lidarr' });
    }, 20_000);
});

// A row stays as it was through a run that could not tell: only Lidarr taking the album, or a new answer, changes it
describe('syncLidarr and the rows of releases Lidarr cannot pin', () => {
    const ORIGINAL = '1aawyAB9vmqN3uQ7FjRGTy';
    const REMIX = '2aawyAB9vmqN3uQ7FjRGTy';
    const releases = [{ id: 1, foreignReleaseId: 'rel-original', title: 'Cola', monitored: true }, { id: 2, foreignReleaseId: 'rel-remix', title: 'Cola (Robin Schulz remix)', monitored: false }];
    const notFound = () => Object.assign(new Error('Request failed with status code 404'), { isAxiosError: true, response: { status: 404, headers: {} } });
    let album: { anyReleaseOk: boolean; releases: typeof releases };
    let lidarrDown: boolean;
    let musicBrainzDown: boolean;

    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'lidarr-job-'));
        process.env.STORAGE_DIR = dir;
        process.env.LIDARR_API_KEY = 'key';
        lidarrDown = false;
        musicBrainzDown = false;
        writeFileSync(join(dir, 'lidarr.json'), JSON.stringify({ enabled: true, url: 'http://lidarr.test', root_folder_path: '/m', quality_profile_id: 1, metadata_profile_id: 1, auto_sync: true }));
        writeFileSync(join(dir, 'missing_albums_lidarr.json'), JSON.stringify([
            { artist_name: 'CAMELPHAT', album_name: 'Cola', spotify_album_id: ORIGINAL },
            { artist_name: 'CAMELPHAT', album_name: 'Cola (Robin Schulz Remix)', spotify_album_id: REMIX }
        ]));
        writeFileSync(join(dir, 'album_musicbrainz_links.json'), JSON.stringify([
            { spotify_album_id: ORIGINAL, musicbrainz_release_group_id: 'rg-cola', musicbrainz_artist_id: 'ar', musicbrainz_release_id: null, musicbrainz_release_required: false, cached_at: Date.now() },
            { spotify_album_id: REMIX, musicbrainz_release_group_id: 'rg-cola', musicbrainz_artist_id: 'ar', musicbrainz_release_id: 'rel-remix', musicbrainz_release_required: true, cached_at: Date.now() }
        ]));
        album = { anyReleaseOk: true, releases: structuredClone(releases) };
        const lidarrAlbum = () => ({ id: 1, foreignAlbumId: 'rg-cola', title: 'Cola', monitored: true, artistId: 1, ...structuredClone(album), statistics: { trackFileCount: 0, totalTrackCount: 1 } });
        getMock.mockReset();
        getMock.mockImplementation(async (url: string) => {
            if (url.includes('musicbrainz.org')) {
                if (musicBrainzDown)
                    throw notFound();

                // The remix release has no status in MusicBrainz
                return { data: { id: 'rel-remix', title: 'Cola (Robin Schulz remix)', status: null, 'release-group': { id: 'rg-cola', title: 'Cola' }, 'artist-credit': [{ artist: { id: 'ar' } }] } };
            }

            if (url.includes('/album/lookup'))
                return { data: [{ ...lidarrAlbum(), artist: { foreignArtistId: 'ar', artistName: 'CAMELPHAT' } }] };

            if (lidarrDown)
                throw new Error('Request failed with status code 500');

            return { data: [lidarrAlbum()] };
        });
        putMock.mockReset();
        putMock.mockImplementation(async (_url: string, body: typeof album) => {
            album = { anyReleaseOk: body.anyReleaseOk, releases: structuredClone(body.releases) };

            return { data: {} };
        });
        postMock.mockReset();
        postMock.mockImplementation(async () => ({ data: {} }));
        vi.spyOn(console, 'log').mockImplementation(() => { /* expected */ });
        vi.spyOn(console, 'error').mockImplementation(() => { /* expected */ });
    });

    afterEach(() => {
        rmSync(dir, { recursive: true, force: true });
        vi.restoreAllMocks();
    });

    it('keeps a dismissed "Shares a Lidarr album" row through a run where Lidarr fails', async () => {
        await syncLidarr();
        expect(readList()[ORIGINAL]).toMatchObject({ stage: 'shared_album' });
        updateUnmappedAlbums(list => setUnmappedDismissed(list, ORIGINAL, true));

        lidarrDown = true;
        await syncLidarr();
        expect(readList()[ORIGINAL]).toMatchObject({ stage: 'shared_album', dismissed: true });

        lidarrDown = false;
        await syncLidarr();
        expect(readList()[ORIGINAL]).toMatchObject({ stage: 'shared_album', dismissed: true });
    }, 60_000);

    // MusicBrainz answered: "Import with Harmony" would make a duplicate
    it('drops a "not in MusicBrainz" row once MusicBrainz has the album, though Lidarr then fails', async () => {
        updateUnmappedAlbums(list => recordUnmapped(list, { spotify_album_id: ORIGINAL, artist_name: 'CAMELPHAT', album_name: 'Cola' }));

        lidarrDown = true;
        await syncLidarr();

        expect(readList()).not.toHaveProperty(ORIGINAL);
    }, 60_000);

    it('lists a remix release with no status as such, and keeps that row while MusicBrainz cannot say', async () => {
        album.releases = album.releases.filter(release => release.foreignReleaseId !== 'rel-remix');
        await syncLidarr();
        expect(readList()[REMIX]).toMatchObject({ stage: 'release_status', releases_without_status: ['rel-remix'] });

        musicBrainzDown = true;
        await syncLidarr();
        expect(readList()[REMIX]).toMatchObject({ stage: 'release_status', releases_without_status: ['rel-remix'] });
    }, 60_000);
});

// After one lookup gives up, calls fail at once for two minutes: without a wait, every album
// after it is logged "unavailable"
describe('syncLidarr when MusicBrainz gives up on a lookup', () => {
    const albumNames = ['A', 'B', 'C', 'D', 'E'];
    const busy = () => Object.assign(new Error('busy'), { isAxiosError: true, response: { status: 503, headers: {} } });
    const logged = () => Object.values(JSON.parse(readFileSync(join(dir, 'lidarr_sync_log.json'), 'utf8')) as Record<string, { error?: string }>);
    let syncLidarrFresh: typeof syncLidarr;
    // Steps the clock until the run ends: one long jump can pass while the run reads a file, before it sets its next timer
    const finish = async (run: Promise<unknown>) => {
        const state = { done: false };
        const ended = run.finally(() => { state.done = true });
        while (!state.done)
            await vi.advanceTimersByTimeAsync(1000);

        await ended;
    };

    beforeEach(async () => {
        dir = mkdtempSync(join(tmpdir(), 'lidarr-job-'));
        process.env.STORAGE_DIR = dir;
        process.env.LIDARR_API_KEY = 'key';
        writeFileSync(join(dir, 'lidarr.json'), JSON.stringify({ enabled: true, url: 'http://lidarr.test', root_folder_path: '/m', quality_profile_id: 1, metadata_profile_id: 1, auto_sync: true }));
        // None mapped yet, so each album needs MusicBrainz
        writeFileSync(join(dir, 'missing_albums_lidarr.json'), JSON.stringify(albumNames.map((name, i) => (
            { artist_name: 'Artist', album_name: name, spotify_album_id: `${i}aawyAB9vmqN3uQ7FjRGTy` }
        ))));
        getMock.mockReset();
        vi.spyOn(console, 'log').mockImplementation(() => { /* expected */ });
        // The MusicBrainz client keeps its outage state in the module: each test starts with none
        vi.resetModules();
        ({ syncLidarr: syncLidarrFresh } = await import('./lidarr'));
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
        rmSync(dir, { recursive: true, force: true });
        vi.restoreAllMocks();
    });

    it('waits the outage out and looks the rest of the list up', async () => {
        let calls = 0;
        // Busy for the first lookup and its three retries, then answering "nothing by that name"
        getMock.mockImplementation(async () => {
            if (++calls <= 4)
                throw busy();

            return { data: {} };
        });

        await finish(syncLidarrFresh());

        expect(logged().map(log => log.error)).toEqual(albumNames.map(() => 'No MusicBrainz entry found'));
    });

    it('stops waiting when MusicBrainz stays down', async () => {
        getMock.mockImplementation(async () => { throw busy() });

        await finish(syncLidarrFresh());

        expect(logged().map(log => log.error)).toEqual(albumNames.map(() => 'MusicBrainz unavailable, retrying next sync'));
    });

    it('does not take an album answered from the cache for MusicBrainz being back', async () => {
        const ids = Array.from({ length: 16 }, (_, i) => `${String.fromCodePoint(97 + i)}aawyAB9vmqN3uQ7FjRGTy`);
        writeFileSync(join(dir, 'missing_albums_lidarr.json'), JSON.stringify(ids.map((id, i) => (
            { artist_name: 'Artist', album_name: `Album ${i}`, spotify_album_id: id }
        ))));
        // Every other album is a recent miss, answered without asking MusicBrainz
        writeFileSync(join(dir, 'album_musicbrainz_misses.json'), JSON.stringify(
            ids.filter((_, i) => i % 2 === 1).map(id => ({ spotify_album_id: id, cached_at: Date.now() }))
        ));
        getMock.mockImplementation(async () => { throw busy() });
        const log = vi.spyOn(console, 'log').mockImplementation(() => { /* expected */ });

        await finish(syncLidarrFresh());

        // Eight albums need MusicBrainz, and the run waits for five of them
        expect(log.mock.calls.filter(([line]) => String(line).startsWith('MusicBrainz unavailable, asking again'))).toHaveLength(5);
    });

    it('keeps its waits for an outage when MusicBrainz refuses a search outright', async () => {
        const ids = Array.from({ length: 6 }, (_, i) => `${i}aawyAB9vmqN3uQ7FjRGTy`);
        writeFileSync(join(dir, 'missing_albums_lidarr.json'), JSON.stringify(ids.map((id, i) => (
            { artist_name: 'Artist', album_name: `Album ${i}`, spotify_album_id: id }
        ))));
        let busyCalls = 0;
        // Five searches refused with a 403, which starts no outage; then the last album's lookup meets one
        getMock.mockImplementation(async (url: string) => {
            if (url.includes(ids[5] ?? '') && ++busyCalls <= 4)
                throw busy();

            if (busyCalls === 0 && url.includes('/release-group/'))
                throw Object.assign(new Error('refused'), { isAxiosError: true, response: { status: 403, headers: {} } });

            return { data: {} };
        });
        const log = vi.spyOn(console, 'log').mockImplementation(() => { /* expected */ });

        await finish(syncLidarrFresh());

        expect(logged().map(log => log.error)).toEqual([...ids.slice(0, 5).map(() => 'MusicBrainz unavailable, retrying next sync'), 'No MusicBrainz entry found']);
        expect(log.mock.calls.filter(([line]) => String(line).startsWith('MusicBrainz unavailable, asking again')).map(([line]) => line))
            .toEqual(['MusicBrainz unavailable, asking again in 120s: Artist - Album 5']);
    });
});
