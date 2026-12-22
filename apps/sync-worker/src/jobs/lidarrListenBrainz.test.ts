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

const SPOTIFY_ALBUM = '4aawyAB9vmqN3uQ7FjRGTy';
let dir: string;

const readList = () => JSON.parse(readFileSync(join(dir, 'lidarr_unmapped_albums.json'), 'utf8'));

// Its album id is a MusicBrainz release id, not a Spotify id
describe('syncLidarr with an album from a ListenBrainz playlist', () => {
    const RELEASE = '1637ac31-0dde-4552-8701-269d5d6730e1';
    const EDITION = 'Unleashed (Deluxe Edition)';
    const logged = () => Object.values(JSON.parse(readFileSync(join(dir, 'lidarr_sync_log.json'), 'utf8')) as Record<string, { album_name: string; status: string; error?: string }>)
        .map(({ album_name, status, error }) => ({ album_name, status, error }));
    const selected = () => album.releases.filter(release => release.monitored).map(release => release.foreignReleaseId);
    let album: { anyReleaseOk: boolean; releases: { id: number; foreignReleaseId: string; title: string; monitored: boolean }[] };
    let releaseTitle: string;
    let inLidarrMetadata: boolean;
    let spotifyLinked: boolean;
    let searches: number;
    // What the playlist, MusicBrainz and Lidarr call the track's release; Lidarr has the plain album's release selected
    const theReleaseIs = (title: string) => {
        releaseTitle = title;
        writeFileSync(join(dir, 'missing_tracks_lidarr.json'), JSON.stringify([{ artist_name: 'Skillet', album_name: title, spotify_album_id: RELEASE }]));
        album = { anyReleaseOk: true, releases: [{ id: 1, foreignReleaseId: 'rel-plain', title: 'Unleashed', monitored: true }, { id: 2, foreignReleaseId: RELEASE, title, monitored: false }] };
    };

    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'lidarr-job-'));
        process.env.STORAGE_DIR = dir;
        process.env.LIDARR_API_KEY = 'key';
        // Pinning is on: a Spotify album's release would be pinned
        writeFileSync(join(dir, 'lidarr.json'), JSON.stringify({ enabled: true, url: 'http://lidarr.test', root_folder_path: '/m', quality_profile_id: 1, metadata_profile_id: 1, auto_sync: true, pin_spotify_release: true }));
        theReleaseIs(EDITION);
        inLidarrMetadata = true;
        spotifyLinked = true;
        searches = 0;
        const lidarrAlbum = () => ({ id: 1, foreignAlbumId: 'rg-unleashed', title: 'Unleashed', monitored: true, artistId: 1, ...structuredClone(album), statistics: { trackFileCount: 0, totalTrackCount: 12 } });
        getMock.mockReset();
        getMock.mockImplementation(async (url: string) => {
            // As MusicBrainz answers for a Spotify URL it has not on file
            if (url.includes('musicbrainz.org/ws/2/url') && !spotifyLinked)
                throw Object.assign(new Error('Request failed with status code 404'), { isAxiosError: true, response: { status: 404, headers: {} } });

            // The Spotify URL MusicBrainz has on file for the same release
            if (url.includes('musicbrainz.org/ws/2/url'))
                return { data: { relations: [{ direction: 'backward', 'target-type': 'release', release: { id: RELEASE, title: releaseTitle } }] } };

            if (url.includes('musicbrainz.org'))
                return { data: { id: RELEASE, title: releaseTitle, status: 'Official', 'release-group': { id: 'rg-unleashed', title: 'Unleashed' }, 'artist-credit': [{ artist: { id: 'ar' } }] } };

            if (!inLidarrMetadata)
                return { data: [] };

            return { data: [url.includes('/album/lookup') ? { ...lidarrAlbum(), artist: { foreignArtistId: 'ar', artistName: 'Skillet' } } : lidarrAlbum()] };
        });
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

    it.each([
        ['searches an edition of the album itself with any release, and selects none', EDITION, true, 'rel-plain', 'Album already monitored, search triggered'],
        // Searched with any release, Lidarr could take the plain album, without the track
        ['selects a release that is another recording than its album, then searches', 'Unleashed Beyond', false, RELEASE, 'Album already monitored, the wanted release selected, search triggered']
    ])('%s, with pinning on', async (_case, title, anyReleaseOk, release, message) => {
        theReleaseIs(title);

        await syncLidarr();

        expect({ anyReleaseOk: album.anyReleaseOk, selected: selected() }).toEqual({ anyReleaseOk, selected: [release] });
        expect(searches).toBe(1);
        expect(logged()).toEqual([{ album_name: title, status: 'success', error: message }]);
    }, 20_000);

    // The saved Spotify album is the one a pin to Spotify's edition goes by
    it("pins Spotify's edition when a saved Spotify album lists the album too", async () => {
        writeFileSync(join(dir, 'missing_albums_lidarr.json'), JSON.stringify([{ artist_name: 'Skillet', album_name: EDITION, spotify_album_id: SPOTIFY_ALBUM }]));

        await syncLidarr();

        expect({ anyReleaseOk: album.anyReleaseOk, selected: selected() }).toEqual({ anyReleaseOk: false, selected: [RELEASE] });
        expect(logged()).toEqual([{ album_name: EDITION, status: 'success', error: 'Album already monitored, the wanted release selected, search triggered' }]);
    }, 20_000);

    it.each([
        ['from a saved Spotify album', 'missing_albums_lidarr.json', {}],
        ['from a Spotify playlist, as the playlists job lists it', 'missing_tracks_lidarr.json', { musicbrainz_release_id: RELEASE }]
    ])("looks up by ListenBrainz's release, and pins none, an album MusicBrainz has no link for under its Spotify id: %s", async (_case, file, merged) => {
        writeFileSync(join(dir, file), JSON.stringify([{ artist_name: 'Skillet', album_name: EDITION, spotify_album_id: SPOTIFY_ALBUM, ...merged }]));
        spotifyLinked = false;

        await syncLidarr();

        expect({ anyReleaseOk: album.anyReleaseOk, selected: selected() }).toEqual({ anyReleaseOk: true, selected: ['rel-plain'] });
        expect(logged()).toEqual([{ album_name: EDITION, status: 'success', error: 'Album already monitored, search triggered' }]);
        const asked = getMock.mock.calls.map(([url]) => new URL(url as string));
        expect(asked.filter(url => url.hostname === 'musicbrainz.org').map(url => url.pathname)).toEqual(['/ws/2/url', `/ws/2/release/${RELEASE}`]);
    }, 20_000);

    it("lists it under its MusicBrainz release id while Lidarr's metadata lacks the album", async () => {
        inLidarrMetadata = false;

        await syncLidarr();

        expect(readList()[RELEASE]).toMatchObject({ spotify_album_id: RELEASE, artist_name: 'Skillet', album_name: EDITION, stage: 'lidarr', attempts: 1 });
        expect(searches).toBe(0);
    }, 20_000);
});
