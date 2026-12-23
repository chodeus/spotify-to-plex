import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The web app has no test runner, so its real /api/lidarr/unmapped handler runs here, on the real list file
vi.mock('@/helpers/errors/generateError', async () => import('../../../web/src/helpers/errors/generateError'));

const SPOTIFY_ALBUM = '72PfrevnGAsfQXknMYKGVu';
// A ListenBrainz track's album id is a MusicBrainz release id
const RELEASE = '1637ac31-0dde-4552-8701-269d5d6730e1';
const APPLE_ALBUM = '1440935467';
const row = (id: string) => ({ spotify_album_id: id, artist_name: 'Artist', album_name: 'Album', first_seen: 1, last_checked: 1, attempts: 1, stage: 'lidarr' });

let dir: string;
const stored = () => JSON.parse(readFileSync(join(dir, 'lidarr_unmapped_albums.json'), 'utf8'));

async function patch(body: unknown) {
    const { default: handler } = await import('../../../web/pages/api/lidarr/unmapped');
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
    await handler({ method: 'PATCH', url: '/api/lidarr/unmapped', headers: {}, query: {}, body } as never, res as never);

    return { status: res.status.mock.calls[0]?.[0], body: res.json.mock.calls[0]?.[0] };
}

describe('PATCH /api/lidarr/unmapped', () => {
    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'unmapped-api-'));
        process.env.STORAGE_DIR = dir;
        writeFileSync(join(dir, 'lidarr_unmapped_albums.json'), JSON.stringify({ [SPOTIFY_ALBUM]: row(SPOTIFY_ALBUM), [RELEASE]: row(RELEASE), [APPLE_ALBUM]: row(APPLE_ALBUM) }));
    });
    afterEach(() => { rmSync(dir, { recursive: true, force: true }) });

    it.each([['a Spotify album id', SPOTIFY_ALBUM], ['a MusicBrainz release id', RELEASE], ['an Apple Music album id', APPLE_ALBUM]])('dismisses, then restores, the album listed under %s', async (_kind, id) => {
        expect(await patch({ spotify_album_id: id, dismissed: true })).toEqual({ status: 200, body: { ...row(id), dismissed: true } });
        expect(stored()[id]).toEqual({ ...row(id), dismissed: true });

        expect(await patch({ spotify_album_id: id, dismissed: false })).toEqual({ status: 200, body: row(id) });
        expect(stored()[id]).toEqual(row(id));
    });

    it("refuses an id of no source's shape, and an album that is not listed, and leaves the list as it was", async () => {
        const before = stored();

        expect(await patch({ spotify_album_id: 'constructor', dismissed: true })).toEqual({ status: 400, body: { message: 'spotify_album_id (the id of an album on the list) and dismissed are required' } });
        expect(await patch({ spotify_album_id: RELEASE.replace('1637', '9999'), dismissed: true })).toEqual({ status: 404, body: { message: 'Album is not on the list' } });
        expect(stored()).toEqual(before);
    });
});
