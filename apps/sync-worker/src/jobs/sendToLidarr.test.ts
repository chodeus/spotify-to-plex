import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import axios from 'axios';

// Only HTTP is faked: storage, the MusicBrainz cache and the unmapped list are the real ones
vi.mock('axios', () => ({
    default: { get: vi.fn(), put: vi.fn(), post: vi.fn(), isAxiosError: (error: { isAxiosError?: boolean }) => error?.isAxiosError === true }
}));

const { syncLidarr } = await import('./lidarr');

const SECOND = 1000;
const MINUTE = 60 * SECOND;

type Sent = { name: string; artist?: string; group?: string; release?: string; required?: boolean };
type Release = { id: number; foreignReleaseId: string; title: string; monitored: boolean };
type Album = { id: number; foreignAlbumId: string; title: string; artist: string; monitored: boolean; anyReleaseOk: boolean; releases: Release[]; statistics?: { trackFileCount: number; totalTrackCount: number } };
type Command = { key: string; ms: number; start?: () => void; done: () => void; state: 'queued' | 'started' };

const groupOf = ({ name, group = `rg-${name}` }: Sent) => group;
const artistOf = ({ name, artist = `ar-${name}` }: Sent) => artist;

/**
 * A Lidarr that runs three commands at a time, in order. An add queues its artist's refresh, 5 s, which loads the releases
 * of the albums there when it started; one that is queued or running swallows the next. A search takes 4 minutes.
 */
function fakeLidarr(sent: Sent[], options: { refused?: string; unreadable?: string; neverLoad?: string[] } = {}) {
    const albums = new Map<string, Album>();
    const synced = new Set<string>();
    const commands: Command[] = [];
    const searches: { album: string; selected?: string; anyReleaseOk: boolean }[] = [];
    const sentFor = (foreignAlbumId: string) => sent.filter(item => groupOf(item) === foreignAlbumId);
    const releasesOf = (foreignAlbumId: string): Release[] => ['rel-first', ...sentFor(foreignAlbumId).flatMap(({ release }) => release ?? [])]
        .map((foreignReleaseId, i) => ({ id: i + 1, foreignReleaseId, title: i === 0 ? 'Single' : `Single (${foreignReleaseId})`, monitored: i === 0 }));

    const run = () => {
        for (const command of commands.filter(({ state }) => state === 'queued').slice(0, 3 - commands.filter(({ state }) => state === 'started').length)) {
            command.state = 'started';
            command.start?.();
            setTimeout(() => {
                command.done();
                commands.splice(commands.indexOf(command), 1);
                run();
            }, command.ms);
        }
    };
    const push = (command: Omit<Command, 'state'>) => {
        if (!commands.some(({ key }) => key === command.key))
            commands.push({ ...command, state: 'queued' });

        run();
    };
    const load = (album: Album) => {
        if (options.neverLoad?.includes(album.title))
            return;

        album.releases = releasesOf(album.foreignAlbumId);
        album.statistics = { trackFileCount: 0, totalTrackCount: 1 };
    };
    const refresh = (album: Album) => {
        if (synced.has(album.artist)) {
            push({ key: `refresh album ${album.id}`, ms: 5 * SECOND, done: () => load(album) });

            return;
        }

        let listed: Album[] = [];
        push({
            key: `refresh artist ${album.artist}`,
            ms: 5 * SECOND,
            start: () => { listed = [...albums.values()].filter(({ artist }) => artist === album.artist) },
            done: () => {
                listed.forEach(load);
                synced.add(album.artist);
            }
        });
    };

    (axios.get as unknown as Mock).mockImplementation(async (url: string) => {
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
        if (url.endsWith('/command')) {
            const album = [...albums.values()].find(({ id }) => id === body.albumIds[0]);
            searches.push({ album: album?.title ?? '', selected: album?.releases.find(({ monitored }) => monitored)?.foreignReleaseId, anyReleaseOk: !!album?.anyReleaseOk });
            push({ key: `search ${album?.id}`, ms: 4 * MINUTE, done: () => { /* nothing found */ } });

            return { data: {} };
        }

        const refusal = body.title === options.refused ? [{ errorMessage: 'Root folder is full' }] : [{ errorCode: 'AlbumExistsValidator' }];
        if (body.title === options.refused || albums.has(body.foreignAlbumId))
            throw Object.assign(new Error('Request failed with status code 400'), { isAxiosError: true, response: { status: 400, data: refusal } });

        const album: Album = { id: albums.size + 1, foreignAlbumId: body.foreignAlbumId, title: body.title, artist: body.artist.foreignArtistId, monitored: body.monitored, anyReleaseOk: true, releases: [] };
        albums.set(album.foreignAlbumId, album);
        refresh(album);

        return { data: album };
    });

    return { albums, searches };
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

        const start = Date.now();
        const state = { done: false };
        const ended = syncLidarr().finally(() => { state.done = true });
        // In steps: one long jump can pass while the run reads a file, before it sets its next timer
        while (!state.done)
            await vi.advanceTimersByTimeAsync(SECOND);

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

    it('gives up once for all the albums that never load, and searches those another release will do for', async () => {
        const sent = [{ name: 'A', release: 'rel-A' }, { name: 'B', release: 'rel-B' }, { name: 'C', release: 'rel-C', required: true }, { name: 'D', release: 'rel-D' }];
        const { searches } = fakeLidarr(sent, { neverLoad: ['A', 'B', 'C'] });

        const took = await sync(sent);

        expect(searches).toEqual([{ album: 'A', selected: undefined, anyReleaseOk: true }, { album: 'B', selected: undefined, anyReleaseOk: true }, { album: 'D', selected: 'rel-D', anyReleaseOk: false }]);
        expect(logged().find(({ album_name }) => album_name === 'C')).toMatchObject({ status: 'error', error: expect.stringContaining("had not loaded the album's releases yet; not searched") });
        expect(took).toBeGreaterThan(90 * SECOND);
        expect(took).toBeLessThan(3 * MINUTE);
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
