import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import axios from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The web app has no test runner, so its real /api/lidarr/send-album handler runs here, on the real list and cache files
vi.mock('@/helpers/errors/generateError', async () => import('../../../web/src/helpers/errors/generateError'));
const { default: handler } = await import('../../../web/pages/api/lidarr/send-album');

const ALBUM = '72PfrevnGAsfQXknMYKGVu';
const REFRESH_MS = 600_000;
const RELEASES = [{ id: 1, foreignReleaseId: 'rel-original', title: 'Hooked', monitored: true }, { id: 2, foreignReleaseId: 'rel-spotify', title: 'Hooked (Spotify edition)', monitored: false }];

let dir: string;
// The release each search was set to, or false for any
let searched: (string | false | undefined)[];
const listed = () => JSON.parse(readFileSync(join(dir, 'lidarr_unmapped_albums.json'), 'utf8'))[ALBUM];

/** Lidarr with other searches ahead of the refresh that its add queues, which loads the album's releases. */
function busyLidarr() {
    let album: Record<string, any> | undefined;
    let refresh = 'queued';
    vi.spyOn(axios, 'get').mockImplementation(async url => {
        // Lidarr answers the lookup of an album it has with that album's id
        if (url.includes('/album/lookup'))
            return { data: [{ id: album?.id ?? 0, foreignAlbumId: 'rg-1', title: 'Hooked', releases: RELEASES, artist: { foreignArtistId: 'ar-1', artistName: 'NOTION' } }] };

        return { data: url.endsWith('/command') ? [{ id: 3, name: 'RefreshArtist', status: refresh, body: { artistIds: [1] } }] : [album] };
    });
    vi.spyOn(axios, 'put').mockImplementation(async (_url, body) => {
        album = body as typeof album;

        return { data: album };
    });
    vi.spyOn(axios, 'post').mockImplementation(async url => {
        if (url.endsWith('/command')) {
            searched.push(album?.anyReleaseOk === false && album.releases.find((release: { monitored: boolean }) => release.monitored)?.title);

            return { data: {} };
        }

        album = { id: 7, foreignAlbumId: 'rg-1', title: 'Hooked', monitored: true, artistId: 1, anyReleaseOk: true, releases: [] };
        setTimeout(() => {
            refresh = 'completed';
            album = { ...album, releases: RELEASES, statistics: { trackFileCount: 0, totalTrackCount: 10 } };
        }, REFRESH_MS);

        return { data: album };
    });
}

async function send() {
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
    const answered = handler({ method: 'POST', url: '/api/lidarr/send-album', headers: {}, query: {}, body: { spotify_album_id: ALBUM, artist_name: 'NOTION', album_name: 'Hooked' } } as never, res as never);
    // The settings are read from disk first, in real time
    await vi.waitFor(() => { expect(axios.get).toHaveBeenCalled() });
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

    it('does not search before Lidarr has loaded the releases, says so, and does when it is sent again', async () => {
        busyLidarr();
        const notYet = { status: 200, body: { success: false, message: 'Lidarr has the album but has not loaded its releases yet, so it was not searched. Try again in a few minutes' } };

        expect(await send()).toEqual(notYet);
        expect(await send()).toEqual(notYet);
        expect(searched).toEqual([]);
        expect(listed()).toMatchObject({ stage: 'lidarr' });

        await vi.advanceTimersByTimeAsync(REFRESH_MS);
        expect(await send()).toMatchObject({ status: 200, body: { success: true } });
        expect(searched).toEqual(['Hooked (Spotify edition)']);
        expect(listed()).toBeUndefined();
    });
});
