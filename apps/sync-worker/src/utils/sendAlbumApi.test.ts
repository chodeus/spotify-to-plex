import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import axios from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The web app has no test runner, so its real /api/lidarr/send-album handler runs here, on the real list and cache files
vi.mock('@/helpers/errors/generateError', async () => import('../../../web/src/helpers/errors/generateError'));
const { default: handler } = await import('../../../web/pages/api/lidarr/send-album');

const ALBUM = '72PfrevnGAsfQXknMYKGVu';
const LOAD_MS = 600_000;
const REFRESH_MS = 700_000;
const RELEASES = [{ id: 1, foreignReleaseId: 'rel-original', title: 'Hooked', monitored: true }, { id: 2, foreignReleaseId: 'rel-spotify', title: 'Hooked (Spotify edition)', monitored: false }];

let dir: string;
// The release each search was set to, or false for any
let searched: (string | false | undefined)[];
const listed = () => JSON.parse(readFileSync(join(dir, 'lidarr_unmapped_albums.json'), 'utf8'))[ALBUM];

/** Lidarr with a slow refresh, which loads the album's releases and at its end saves the album as it was; dropped: the add queues none. */
function busyLidarr({ dropped = false } = {}) {
    let album: Record<string, any> | undefined;
    // Another artist's refresh never ends
    const commands = [{ id: 1, name: 'RefreshArtist', status: 'started', body: { artistIds: [2] } as Record<string, unknown> }];
    const refresh = (name: string, body: Record<string, unknown>) => {
        if (commands.some(command => command.name === name && command.body.albumId === body.albumId && command.status === 'started' && command.id > 1))
            return;

        const command = { id: commands.length + 1, name, status: 'started', body };
        commands.push(command);
        setTimeout(() => { album = { ...album, releases: RELEASES, statistics: { trackFileCount: 0, totalTrackCount: 10 } } }, LOAD_MS);
        setTimeout(() => {
            command.status = 'completed';
            album = { ...album, anyReleaseOk: true, releases: RELEASES };
        }, REFRESH_MS);
    };
    vi.spyOn(axios, 'get').mockImplementation(async url => {
        // Lidarr answers the lookup of an album it has with that album's id
        if (url.includes('/album/lookup'))
            return { data: [{ id: album?.id ?? 0, foreignAlbumId: 'rg-1', title: 'Hooked', releases: RELEASES, artist: { foreignArtistId: 'ar-1', artistName: 'NOTION' } }] };

        return { data: url.endsWith('/command') ? commands : [album] };
    });
    vi.spyOn(axios, 'put').mockImplementation(async (_url, body) => {
        album = body as typeof album;

        return { data: album };
    });
    vi.spyOn(axios, 'post').mockImplementation(async (url, body: any) => {
        if (body.name === 'RefreshAlbum')
            refresh(body.name, { albumId: body.albumId });
        else if (url.endsWith('/command'))
            searched.push(album?.anyReleaseOk === false && album.releases.find((release: { monitored: boolean }) => release.monitored)?.title);
        else {
            album = { id: 7, foreignAlbumId: 'rg-1', title: 'Hooked', monitored: true, artistId: 1, anyReleaseOk: true, releases: [] };
            if (!dropped)
                refresh('RefreshArtist', { artistIds: [1] });
        }

        return { data: {} };
    });

    return { album: () => album };
}

async function send() {
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
    const asked = vi.mocked(axios.get).mock.calls.length;
    const answered = handler({ method: 'POST', url: '/api/lidarr/send-album', headers: {}, query: {}, body: { spotify_album_id: ALBUM, artist_name: 'NOTION', album_name: 'Hooked' } } as never, res as never);
    // The settings are read from disk first, in real time
    await vi.waitFor(() => { expect(vi.mocked(axios.get).mock.calls.length).toBeGreaterThan(asked) });
    await vi.advanceTimersByTimeAsync(95_000);
    await answered;

    return { status: res.status.mock.calls[0]?.[0], body: res.json.mock.calls[0]?.[0] };
}

describe('POST /api/lidarr/send-album with a busy Lidarr', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.stubEnv('LIDARR_API_KEY', 'key');
        dir = mkdtempSync(join(tmpdir(), 'send-album-'));
        vi.stubEnv('STORAGE_DIR', dir);
        searched = [];
        writeFileSync(join(dir, 'lidarr.json'), JSON.stringify({ enabled: true, url: 'http://lidarr:8686', root_folder_path: '/music', quality_profile_id: 1, metadata_profile_id: 1, pin_spotify_release: true }));
        writeFileSync(join(dir, 'album_musicbrainz_links.json'), JSON.stringify([{ spotify_album_id: ALBUM, musicbrainz_release_group_id: 'rg-1', musicbrainz_artist_id: 'ar-1', musicbrainz_release_id: 'rel-spotify', musicbrainz_release_required: false, cached_at: 1 }]));
        writeFileSync(join(dir, 'lidarr_unmapped_albums.json'), JSON.stringify({ [ALBUM]: { spotify_album_id: ALBUM, artist_name: 'NOTION', album_name: 'Hooked', first_seen: 1, last_checked: 1, attempts: 1, stage: 'musicbrainz' } }));
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllEnvs();
        vi.restoreAllMocks();
        rmSync(dir, { recursive: true, force: true });
    });

    const notYet = { status: 200, body: { success: false, message: 'Lidarr has the album but is still loading it, so it was not searched. Try again in a few minutes' } };

    it.each([
        ['its refresh runs', {}],
        ['it dropped the refresh, which is then asked for', { dropped: true }]
    ])('does not search while Lidarr loads the album, says so, and does when it is sent again: %s', async (_case, options) => {
        const lidarr = busyLidarr(options);

        expect(await send()).toEqual(notYet);
        expect(await send()).toEqual(notYet);
        expect(listed()).toMatchObject({ stage: 'loading' });

        // The refresh asked for after a drop starts within the first send
        await vi.advanceTimersByTimeAsync(LOAD_MS - 95_000);
        // Loaded, but the refresh has not ended: it would undo the choice of release
        expect(lidarr.album()?.statistics).toBeDefined();
        expect(await send()).toEqual(notYet);
        expect(searched).toEqual([]);

        await vi.advanceTimersByTimeAsync(REFRESH_MS - LOAD_MS);
        expect(await send()).toMatchObject({ status: 200, body: { success: true } });
        expect(searched).toEqual(['Hooked (Spotify edition)']);
        expect(listed()).toBeUndefined();
    });
});
