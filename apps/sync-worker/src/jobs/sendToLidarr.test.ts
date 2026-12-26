import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import axios from 'axios';
import { NOT_LOADED_MESSAGE } from '@spotify-to-plex/shared-utils/lidarr/monitorAndSearchAlbum';

// Only HTTP is faked: storage, the MusicBrainz cache and the unmapped list are the real ones
vi.mock('axios', () => ({
    default: { get: vi.fn(), put: vi.fn(), post: vi.fn(), isAxiosError: (error: { isAxiosError?: boolean }) => error?.isAxiosError === true }
}));

const { syncLidarr } = await import('./lidarr');

const SECOND = 1000;
const MINUTE = 60 * SECOND;

type Sent = { name: string; artist?: string; group?: string; release?: string; required?: boolean };
type Release = { id: number; foreignReleaseId: string; title: string; monitored: boolean };
type Album = { id: number; foreignAlbumId: string; title: string; artist: string; artistId: number; monitored: boolean; anyReleaseOk: boolean; releases: Release[]; statistics?: { trackFileCount: number; totalTrackCount: number } };
type Command = { id: number; name: string; key: number | string; ms: number; start?: () => void; done: () => void; status: 'queued' | 'started' | 'completed' };

const groupOf = ({ name, group = `rg-${name}` }: Sent) => group;
const artistOf = ({ name, artist = `ar-${name}` }: Sent) => artist;

// busyMs: three searches of that length were running before the job; refreshing: with another artist's refresh behind them
type Options = { refused?: string; unreadable?: string; neverLoad?: string[]; inLibrary?: string[]; busyMs?: number; refreshing?: boolean };

/** A Lidarr that runs three commands at a time, in order, and drops an equal command while one is queued or running. */
function fakeLidarr(sent: Sent[], options: Options = {}) {
    const albums = new Map<string, Album>();
    const synced = new Set<string>();
    const commands: Command[] = [];
    const searches: { album: string; selected?: string; anyReleaseOk: boolean }[] = [];
    const sentFor = (foreignAlbumId: string) => sent.filter(item => groupOf(item) === foreignAlbumId);
    const releasesOf = (foreignAlbumId: string): Release[] => ['rel-first', ...sentFor(foreignAlbumId).flatMap(({ release }) => release ?? [])]
        .map((foreignReleaseId, i) => ({ id: i + 1, foreignReleaseId, title: i === 0 ? 'Single' : `Single (${foreignReleaseId})`, monitored: i === 0 }));

    const artistIdOf = (artist: number | string) => sent.findIndex(item => artistOf(item) === artist) + 1;
    const withStatus = (wanted: Command['status']) => commands.filter(({ status }) => status === wanted);
    const run = () => {
        for (const command of withStatus('queued').slice(0, 3 - withStatus('started').length)) {
            command.status = 'started';
            command.start?.();
            setTimeout(() => {
                command.done();
                command.status = 'completed';
                run();
            }, command.ms);
        }
    };
    const push = (command: Omit<Command, 'id' | 'status'>) => {
        if (![...withStatus('queued'), ...withStatus('started')].some(({ name, key }) => name === command.name && key === command.key))
            commands.push({ ...command, id: commands.length + 1, status: 'queued' });

        run();
    };
    const search = (key: number | string, ms: number) => push({ name: 'AlbumSearch', key, ms, done: () => { /* nothing found */ } });
    const load = (album: Album) => {
        if (options.neverLoad?.includes(album.title))
            return;

        album.releases = releasesOf(album.foreignAlbumId);
        album.statistics = { trackFileCount: 0, totalTrackCount: 1 };
    };
    // Loads the releases halfway, and at its end saves the albums it began with as they were
    const refresh = (added: Album) => {
        const whole = !synced.has(added.artist);
        let before: Album[] = [];
        push({
            name: whole ? 'RefreshArtist' : 'RefreshAlbum',
            key: whole ? added.artist : added.id,
            ms: 10 * SECOND,
            start: () => {
                before = structuredClone([...albums.values()].filter(({ id, artist }) => (whole ? artist === added.artist : id === added.id)));
                setTimeout(() => { before.forEach(({ foreignAlbumId }) => load(albums.get(foreignAlbumId)!)) }, 5 * SECOND);
            },
            done: () => {
                before.forEach(({ foreignAlbumId, monitored, anyReleaseOk }) => Object.assign(albums.get(foreignAlbumId)!, { monitored, anyReleaseOk }));
                synced.add(added.artist);
            }
        });
    };
    const add = (foreignAlbumId: string, title: string, artist: string, monitored: boolean) => {
        const album: Album = { id: albums.size + 1, foreignAlbumId, title, artist, artistId: artistIdOf(artist), monitored, anyReleaseOk: true, releases: [] };
        albums.set(foreignAlbumId, album);

        return album;
    };

    // In the library, and not monitored: as Lidarr takes in the rest of a discography
    for (const item of sent.filter(({ name }) => options.inLibrary?.includes(name)))
        load(add(groupOf(item), item.name, artistOf(item), false));

    if (options.busyMs)
        ['x', 'y', 'z'].forEach(key => { search(key, options.busyMs!) });

    if (options.refreshing)
        push({ name: 'RefreshArtist', key: 'other', ms: 10 * SECOND, done: () => { /* another artist's */ } });

    (axios.get as unknown as Mock).mockImplementation(async (url: string) => {
        // As Lidarr answers it: its scheduled refresh names no artist, "Update All" every one, and commands that ended stay listed for a while
        if (url.endsWith('/api/v1/command'))
            return { data: [...[[], [1, 2, 3]].map((artistIds, i) => ({ id: -i, name: 'RefreshArtist', status: 'started', body: { artistIds } })), ...commands.map(({ id, name, key, status }) => ({ id, name, status, body: name === 'RefreshArtist' ? { artistIds: [artistIdOf(key)] } : { albumId: key } }))] };

        const lookup = /lidarr:(.+)$/.exec(url)?.[1];
        if (!lookup) {
            const album = albums.get(new URL(url).searchParams.get('foreignAlbumId') ?? '');

            return { data: album ? [structuredClone(album)] : [] };
        }

        const [item = { name: '' }] = sentFor(lookup);
        const { name } = item;
        const artist = artistOf(item);

        return { data: [{ id: albums.get(lookup)?.id ?? 0, foreignAlbumId: lookup, title: name, releases: name === options.unreadable ? null : releasesOf(lookup), artist: { foreignArtistId: artist, artistName: artist } }] };
    });
    (axios.put as unknown as Mock).mockImplementation(async (_url: string, body: Album) => {
        Object.assign(albums.get(body.foreignAlbumId) ?? {}, structuredClone(body));

        return { data: {} };
    });
    (axios.post as unknown as Mock).mockImplementation(async (url: string, body: any) => {
        if (body.name === 'RefreshAlbum')
            return { data: {} };

        if (url.endsWith('/command')) {
            const album = [...albums.values()].find(({ id }) => id === body.albumIds[0]);
            searches.push({ album: album?.title ?? '', selected: album?.releases.find(({ monitored }) => monitored)?.foreignReleaseId, anyReleaseOk: !!album?.anyReleaseOk });
            search(album?.id ?? 0, 4 * MINUTE);

            return { data: {} };
        }

        const refusal = body.title === options.refused ? [{ errorMessage: 'Root folder is full' }] : [{ errorCode: 'AlbumExistsValidator' }];
        if (body.title === options.refused || albums.has(body.foreignAlbumId))
            throw Object.assign(new Error('Request failed with status code 400'), { isAxiosError: true, response: { status: 400, data: refusal } });

        const album = add(body.foreignAlbumId, body.title, body.artist.foreignArtistId, body.monitored);
        refresh(album);

        return { data: album };
    });

    return { albums, searches, refresh };
}

describe('syncLidarr with albums that are new to Lidarr', () => {
    let dir: string;

    const logged = () => Object.values(JSON.parse(readFileSync(join(dir, 'lidarr_sync_log.json'), 'utf8')) as Record<string, { album_name: string; status: string; error?: string }>)
        .map(({ album_name, status, error }) => ({ album_name, status, error }));

    /** Runs the job for these albums, and returns how long it took. */
    async function sync(sent: Sent[]) {
        const ids = sent.map((_, i) => `${i}aawyAB9vmqN3uQ7FjRGT`);
        writeFileSync(join(dir, 'missing_albums_lidarr.json'), JSON.stringify(sent.map(({ name }, i) => ({ artist_name: 'Artist', album_name: name, spotify_album_id: ids[i] }))));
        writeFileSync(join(dir, 'album_musicbrainz_links.json'), JSON.stringify(sent.map((item, i) => (
            { spotify_album_id: ids[i], musicbrainz_release_group_id: groupOf(item), musicbrainz_artist_id: artistOf(item), musicbrainz_release_id: item.release ?? null, musicbrainz_release_required: !!item.required, cached_at: Date.now() }
        ))));

        const state = { done: false };
        const asked = vi.mocked(axios.get).mock.calls.length;
        const ended = syncLidarr().finally(() => { state.done = true });
        // The settings are read from disk first, in real time: the clock must not run past a refresh meanwhile
        await vi.waitFor(() => { expect(vi.mocked(axios.get).mock.calls.length).toBeGreaterThan(asked) });

        const start = Date.now();
        // In steps: one long jump can pass before the run sets its next timer
        while (!state.done)
            await vi.advanceTimersByTimeAsync(3 * SECOND);

        await ended;

        return Date.now() - start;
    }

    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'lidarr-send-'));
        process.env.STORAGE_DIR = dir;
        process.env.LIDARR_API_KEY = 'key';
        writeFileSync(join(dir, 'lidarr.json'), JSON.stringify({ enabled: true, url: 'http://lidarr.test', root_folder_path: '/m', quality_profile_id: 1, metadata_profile_id: 1, auto_sync: true, pin_spotify_release: true }));
        vi.spyOn(console, 'log').mockImplementation(() => { /* expected */ });
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
        rmSync(dir, { recursive: true, force: true });
        vi.restoreAllMocks();
    });

    // Three searches fill Lidarr's three threads: a refresh behind them would wait for minutes
    it("selects Spotify's release for each, however long the searches take", async () => {
        const names = ['A', 'B', 'C', 'D', 'E', 'F'];
        const sent = names.map(name => ({ name, release: `rel-${name}` }));
        const { searches } = fakeLidarr(sent);

        const took = await sync(sent);

        expect(searches).toEqual(names.map(name => ({ album: name, selected: `rel-${name}`, anyReleaseOk: false })));
        expect(logged()).toEqual(names.map(name => ({ album_name: name, status: 'success', error: 'Album already monitored, the wanted release selected, search triggered' })));
        expect(took).toBeLessThan(MINUTE);
    });

    it('loads every album of one new artist, whose second refresh Lidarr would drop during the first', async () => {
        const names = ['A', 'B', 'C'];
        const sent = names.map(name => ({ name, artist: 'ar-one', release: `rel-${name}` }));
        const { searches } = fakeLidarr(sent);

        await sync(sent);

        expect(searches).toEqual(names.map(name => ({ album: name, selected: `rel-${name}`, anyReleaseOk: false })));
    });

    it('searches the others, and waits for nothing, when Lidarr refuses one', async () => {
        const sent = ['A', 'B', 'C'].map(name => ({ name, release: `rel-${name}` }));
        const { searches } = fakeLidarr(sent, { refused: 'B' });

        const took = await sync(sent);

        expect(searches.map(({ album }) => album)).toEqual(['A', 'C']);
        expect(logged().map(({ album_name, status }) => ({ album_name, status }))).toEqual([{ album_name: 'A', status: 'success' }, { album_name: 'B', status: 'error' }, { album_name: 'C', status: 'success' }]);
        expect(logged()[1]?.error).toBe('Root folder is full');
        expect(took).toBeLessThan(MINUTE);
    });

    it('sends the others when the answer for one cannot be read', async () => {
        const sent = ['A', 'B'].map(name => ({ name, release: `rel-${name}` }));
        const { searches } = fakeLidarr(sent, { unreadable: 'A' });

        await sync(sent);

        expect(searches.map(({ album }) => album)).toEqual(['B']);
        expect(logged().map(({ album_name, status }) => ({ album_name, status }))).toEqual([{ album_name: 'A', status: 'error' }, { album_name: 'B', status: 'success' }]);
    });

    it('neither searches nor waits for an album that never loads, and says so', async () => {
        const sent = [{ name: 'A', release: 'rel-A' }, { name: 'B', release: 'rel-B', required: true }, { name: 'C', release: 'rel-C' }];
        const { searches } = fakeLidarr(sent, { neverLoad: ['A', 'B'] });

        const took = await sync(sent);

        expect(searches).toEqual([{ album: 'C', selected: 'rel-C', anyReleaseOk: false }]);
        expect(logged().filter(({ status }) => status === 'error')
            .map(({ album_name, error }) => ({ album_name, error }))).toEqual([{ album_name: 'B', error: NOT_LOADED_MESSAGE }, { album_name: 'A', error: NOT_LOADED_MESSAGE }]);
        expect(took).toBeLessThan(MINUTE);
    });

    it('waits while searches from before the run hold the refreshes up', async () => {
        const names = ['A', 'B', 'C', 'D', 'E'];
        const sent = names.map(name => ({ name, release: `rel-${name}`, required: name === 'E' }));
        const { searches } = fakeLidarr(sent, { busyMs: 20 * MINUTE });

        await sync(sent);

        expect(searches.map(({ album, selected }) => ({ album, selected }))).toEqual(['E', 'A', 'B', 'C', 'D'].map(name => ({ album: name, selected: `rel-${name}` })));
        expect(logged().every(({ status }) => status === 'success')).toBe(true);
    });

    it('gives up after an hour when Lidarr never starts the refreshes, once for the whole run, and searches nothing', async () => {
        const sent = [{ name: 'A', artist: 'ar', release: 'rel-A' }, { name: 'B', artist: 'ar', release: 'rel-B' }, { name: 'C', release: 'rel-C', required: true }];
        const { searches } = fakeLidarr(sent, { busyMs: 24 * 60 * MINUTE });

        const took = await sync(sent);

        expect(searches).toEqual([]);
        expect(logged().map(({ status, error }) => ({ status, error }))).toEqual(sent.map(() => ({ status: 'error', error: NOT_LOADED_MESSAGE })));
        expect(took).toBeGreaterThan(60 * MINUTE);
        expect(took).toBeLessThan(62 * MINUTE);
    });

    it.each([
        ['had the only album', { inLibrary: ['A'] }, ['A']],
        ['refused the only album', { refused: 'A' }, []]
    ])("does not wait for another artist's refresh when Lidarr %s", async (_case, options, searched) => {
        const sent = [{ name: 'A', release: 'rel-A' }];
        const { searches } = fakeLidarr(sent, { ...options, busyMs: 20 * MINUTE, refreshing: true });

        const took = await sync(sent);

        expect(searches.map(({ album }) => album)).toEqual(searched);
        expect(took).toBeLessThan(MINUTE);
    });

    it('neither pins nor searches an album Lidarr has while its refresh runs, whose end would undo the pin', async () => {
        const sent = [{ name: 'Had', release: 'rel-had' }];
        const { albums, searches, refresh } = fakeLidarr(sent, { inLibrary: ['Had'] });
        refresh([...albums.values()][0]!);

        await sync(sent);
        expect(searches).toEqual([]);
        expect(logged()).toEqual([{ album_name: 'Had', status: 'error', error: NOT_LOADED_MESSAGE }]);

        await vi.advanceTimersByTimeAsync(MINUTE);
        await sync(sent);
        expect(searches).toEqual([{ album: 'Had', selected: 'rel-had', anyReleaseOk: false }]);
        expect(albums.get('rg-Had')?.anyReleaseOk).toBe(false);
    });

    // The refresh a new album starts saves the artist's other albums as they were when it began
    it('leaves an album Lidarr had monitored and pinned when a new one of its artist is sent with it', async () => {
        const sent = [{ name: 'Had', artist: 'ar', release: 'rel-had' }, { name: 'New', artist: 'ar', release: 'rel-new' }];
        const { albums } = fakeLidarr(sent, { inLibrary: ['Had'] });

        await sync(sent);
        await vi.advanceTimersByTimeAsync(MINUTE);

        expect([...albums.values()].map(({ title, monitored, anyReleaseOk }) => ({ title, monitored, anyReleaseOk }))).toEqual([{ title: 'Had', monitored: true, anyReleaseOk: false }, { title: 'New', monitored: true, anyReleaseOk: false }]);
    });

    // The original is first on the list; searched first, its download would no longer fit the remix's pin
    it('pins a remix before the original of the same new album is searched', async () => {
        const sent = [{ name: 'Cola', artist: 'ar', group: 'rg-cola' }, { name: 'Cola (Remix)', artist: 'ar', group: 'rg-cola', release: 'rel-remix', required: true }];
        const { searches } = fakeLidarr(sent);

        await sync(sent);

        expect(searches.map(({ selected, anyReleaseOk }) => ({ selected, anyReleaseOk }))).toEqual([{ selected: 'rel-remix', anyReleaseOk: false }]);
        expect(logged().map(({ album_name, status }) => ({ album_name, status }))).toEqual([{ album_name: 'Cola (Remix)', status: 'success' }, { album_name: 'Cola', status: 'error' }]);
    });
});
