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

const { syncLidarr } = await import('./lidarr');
const { clearUnmapped, setUnmappedDismissed, updateUnmappedAlbums } = await import('@spotify-to-plex/shared-utils/lidarr/unmappedAlbums');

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
});

// After one lookup gives up, calls fail at once for two minutes: without a wait, every album
// after it is logged "unavailable"
describe('syncLidarr when MusicBrainz gives up on a lookup', () => {
    const albumNames = ['A', 'B', 'C', 'D', 'E'];
    const busy = () => Object.assign(new Error('busy'), { isAxiosError: true, response: { status: 503, headers: {} } });
    const logged = () => Object.values(JSON.parse(readFileSync(join(dir, 'lidarr_sync_log.json'), 'utf8')) as Record<string, { error?: string }>);
    let syncLidarrFresh: typeof syncLidarr;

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

        const run = syncLidarrFresh();
        await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
        await run;

        expect(logged().map(log => log.error)).toEqual(albumNames.map(() => 'No MusicBrainz mapping found'));
    });

    it('stops waiting when MusicBrainz stays down', async () => {
        getMock.mockImplementation(async () => { throw busy() });

        const run = syncLidarrFresh();
        // Five waits of two minutes and their retries, not one per album
        await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
        await run;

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

        const run = syncLidarrFresh();
        await vi.advanceTimersByTimeAsync(40 * 60 * 1000);
        await run;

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

        const run = syncLidarrFresh();
        await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
        await run;

        expect(logged().map(log => log.error)).toEqual([...ids.slice(0, 5).map(() => 'MusicBrainz unavailable, retrying next sync'), 'No MusicBrainz mapping found']);
        expect(log.mock.calls.filter(([line]) => String(line).startsWith('MusicBrainz unavailable, asking again')).map(([line]) => line))
            .toEqual(['MusicBrainz unavailable, asking again in 120s: Artist - Album 5']);
    });
});
