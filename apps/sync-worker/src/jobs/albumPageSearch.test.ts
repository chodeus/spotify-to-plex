import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { Track } from '@spotify-to-plex/shared-types/spotify/Track';
import { DEFAULT_MATCH_FILTERS, DEFAULT_SEARCH_APPROACHES, DEFAULT_TEXT_PROCESSING } from '@spotify-to-plex/music-search/config/default-config';

// Only Plex's HTTP is stubbed: searchAlbum, getById, the matching step, the handler and the cache file are real
vi.mock('@spotify-to-plex/http-client/AxiosRequest', () => ({ AxiosRequest: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));
// The web app's aliases, pointed at the real files: the web app has no test runner of its own
vi.mock('@/helpers/errors/generateError', async () => import('../../../web/src/helpers/errors/generateError'));
vi.mock('cronjob/matchPlaylistTracks', async () => import('./matchPlaylistTracks'));
vi.mock('cronjob/matchAlbumTracks', async () => import('./matchAlbumTracks'));

const { AxiosRequest } = await import('@spotify-to-plex/http-client/AxiosRequest');
const { default: tracksHandler } = await import('../../../web/pages/api/plex/tracks');
const getMock = AxiosRequest.get as unknown as Mock;

const track: Track = { id: 'spotify-1', title: 'Song', album: 'Album', artists: ['Artist'], album_id: 'album-1', duration_ms: 200_000 };
let dir: string;
const albumLink = () => JSON.parse(readFileSync(join(dir, 'track_links.json'), 'utf8')).find((link: { spotify_id: string }) => link.spotify_id == 'album-1');

async function postAlbum() {
    let status = 200;
    const res = {
        status(code: number) {
            status = code;

            return res;
        },
        json() { return res },
        setHeader() { return res },
        end() { return res }
    };
    await tracksHandler({ method: 'POST', url: '/api/plex/tracks', headers: {}, query: {}, body: { items: [track], type: 'spotify-album', album: 'album-1' } } as never, res as never);

    return status;
}

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'album-page-'));
    process.env.STORAGE_DIR = dir;
    // A missing config file is written back unawaited, after the test has removed the folder
    writeFileSync(join(dir, 'plex.json'), JSON.stringify({ uri: 'http://plex.test:32400', token: 'token' }));
    writeFileSync(join(dir, 'match-filters.json'), JSON.stringify(DEFAULT_MATCH_FILTERS));
    writeFileSync(join(dir, 'text-processing.json'), JSON.stringify(DEFAULT_TEXT_PROCESSING));
    writeFileSync(join(dir, 'search-approaches.json'), JSON.stringify(DEFAULT_SEARCH_APPROACHES));
    writeFileSync(join(dir, 'track_links.json'), JSON.stringify([{ spotify_id: 'album-1', plex_id: ['/library/metadata/100'] }]));
    getMock.mockReset();
    vi.spyOn(console, 'log').mockImplementation(() => { /* expected */ });
    vi.spyOn(console, 'error').mockImplementation(() => { /* expected */ });
    vi.spyOn(console, 'warn').mockImplementation(() => { /* expected */ });
});

afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
    delete process.env.STORAGE_DIR;
});

describe('album page search', () => {
    it('fails while Plex is down and keeps the album link it saved before', async () => {
        getMock.mockRejectedValue(new Error('connect ECONNREFUSED'));

        const status = await postAlbum();

        expect(status).toBe(500);
        expect(albumLink().plex_id).toEqual(['/library/metadata/100']);
    });

    it('saves an empty album link when Plex answers that it has no such album', async () => {
        getMock.mockResolvedValue({ data: { MediaContainer: { Hub: [] } } });

        const status = await postAlbum();

        expect(status).toBe(200);
        expect(albumLink().plex_id).toEqual([]);
    });
});
