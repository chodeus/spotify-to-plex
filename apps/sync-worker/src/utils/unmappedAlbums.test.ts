import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { UnmappedAlbum } from '@spotify-to-plex/shared-types/lidarr/UnmappedAlbum';
import { afterAll, expect, test, vi } from 'vitest';
import { groupCounts, unmappedState, unmappedSummary } from '../../../web/src/helpers/unmappedAlbums';

vi.mock('@/helpers/errors/generateError', async () => import('../../../web/src/helpers/errors/generateError'));

const dir = mkdtempSync(join(tmpdir(), 'unmapped-albums-'));
vi.stubEnv('STORAGE_DIR', dir);
afterAll(() => { rmSync(dir, { recursive: true, force: true }) });

const NOW = Date.UTC(2026, 11, 24);
const HOUR = 60 * 60 * 1000;
const album = (rest: Partial<UnmappedAlbum> = {}): UnmappedAlbum => ({ spotify_album_id: '72PfrevnGAsfQXknMYKGVu', artist_name: 'Artist', album_name: 'Album', first_seen: NOW - 100 * HOUR, last_checked: NOW, attempts: 1, ...rest });
const state = (rest: Partial<UnmappedAlbum>) => unmappedState(album(rest), NOW);
const lidarr = (hours: number) => album({ stage: 'lidarr', found_in_musicbrainz: NOW - hours * HOUR });

test('an album that MusicBrainz lacks is for Harmony, also in a list from before stages existed', () => {
    expect(state({ stage: 'musicbrainz' })).toEqual({ group: 'harmony' });
    expect(state({})).toEqual({ group: 'harmony' });
});

test('one without a Harmony link is not counted as an import', () => {
    expect(state({ spotify_album_id: '1637ac31-0dde-4552-8701-269d5d6730e1' })).toEqual({ group: 'fix', hint: 'Harmony cannot import this one. Add it to MusicBrainz yourself.' });
});

test('one that Lidarr does not see yet waits for a day, then needs a fix', () => {
    expect(unmappedState(lidarr(24), NOW)).toEqual({ group: 'waiting', label: 'Waiting for Lidarr', color: 'warning' });
    expect(unmappedState(lidarr(25), NOW)).toMatchObject({ group: 'fix', label: 'Not reaching Lidarr' });
    // Its status was set an hour ago
    expect(unmappedState({ ...lidarr(72), waiting_since: NOW - HOUR }, NOW).group).toBe('waiting');
});

test('one that Lidarr is still loading waits for a day, then needs a fix', () => {
    const loading = (hours: number) => state({ stage: 'loading', found_in_musicbrainz: NOW - 72 * HOUR, waiting_since: NOW - hours * HOUR });
    expect(loading(24)).toEqual({ group: 'waiting', label: 'Loading in Lidarr', color: 'warning' });
    expect(loading(25)).toMatchObject({ group: 'fix', label: 'Not loading in Lidarr' });
});

test('the hints name how many releases to set, and the release that Lidarr holds', () => {
    const releases = (count: number) => state({ stage: 'release_status', releases_without_status: Array.from({ length: count }, (_, i) => `r${i}`) }).hint;
    expect([0, 1, 2, 3].map(count => releases(count))).toEqual(['Set the status on the release.', 'Set the status on the release.', 'Set the status on both releases.', 'Set the status on all 3 releases.']);
    expect(state({ stage: 'shared_album', held_release: 'Lovefool' }).hint).toBe('Lidarr holds the release “Lovefool”, so this one was not searched.');
    expect(state({ stage: 'shared_album' }).hint).toBe('Lidarr holds another release of this album, so this one was not searched.');
});

test('the summary counts what is not hidden', () => {
    const shared = album({ stage: 'shared_album' });
    expect(groupCounts([album(), album(), lidarr(1), shared], NOW)).toEqual({ harmony: 2, waiting: 1, fix: 1 });
    expect(unmappedSummary([album(), album(), lidarr(1), shared, album({ dismissed: true })], NOW)).toBe('2 albums to import with Harmony. 2 more wait for Lidarr or need a fix.');
    expect(unmappedSummary([album(), shared], NOW)).toBe('1 album to import with Harmony. 1 more waits for Lidarr or needs a fix.');
    expect(unmappedSummary([shared], NOW)).toBe('1 album waits for Lidarr or needs a fix.');
    expect(unmappedSummary([lidarr(1), shared], NOW)).toBe('2 albums wait for Lidarr or need a fix.');
    expect(unmappedSummary([album({ dismissed: true })], NOW)).toBe('No albums on the list. The ones that Lidarr cannot add show here after its sync.');
});

test('GET /api/lidarr/unmapped lists the hidden ones too, the newest first', async () => {
    const older = album({ spotify_album_id: '1'.repeat(22), first_seen: 1 });
    const hidden = album({ spotify_album_id: '2'.repeat(22), first_seen: 2, dismissed: true });
    writeFileSync(join(dir, 'lidarr_unmapped_albums.json'), JSON.stringify({ [older.spotify_album_id]: older, [hidden.spotify_album_id]: hidden }));
    const { default: handler } = await import('../../../web/pages/api/lidarr/unmapped');
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
    await handler({ method: 'GET', url: '/api/lidarr/unmapped', headers: {}, query: {} } as never, res as never);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith([hidden, older]);
});
