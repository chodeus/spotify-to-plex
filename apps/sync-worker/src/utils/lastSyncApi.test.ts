import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getNestedSyncLogsForType } from './getNestedSyncLogsForType';
import { emptyMissingLists } from './missingLists';
import { openSyncState, PLAYLISTS_STATE_FILE } from './syncState';

// The web app has no test runner, so its real /api/saved-items/last-sync handler runs here, over files that the worker's own code writes
vi.mock('@/helpers/errors/generateError', async () => import('../../../web/src/helpers/errors/generateError'));

const NOW = new Date(2026, 11, 24, 3, 0);
const HOUR = 60 * 60 * 1000;

let dir: string;

async function lastSyncs() {
    const { default: handler } = await import('../../../web/pages/api/saved-items/last-sync');
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
    await handler({ method: 'GET', url: '/api/saved-items/last-sync', headers: {} } as never, res as never);

    return res.json.mock.calls[0]?.[0];
}

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'last-sync-api-'));
    process.env.STORAGE_DIR = dir;
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
});

afterEach(() => {
    vi.useRealTimers();
    rmSync(dir, { recursive: true, force: true });
});

test('an item counts as synced as soon as its own sync ends, while the job goes on', async () => {
    const { putLog, logComplete } = getNestedSyncLogsForType('playlists');
    const log = putLog('a', 'A');
    expect(await lastSyncs()).toEqual({});

    vi.advanceTimersByTime(HOUR);
    logComplete(log, { first_tracks: 299, songs: 299, found: 280 });
    putLog('b', 'B');

    expect(await lastSyncs()).toEqual({ a: { synced_at: NOW.getTime() + HOUR, first_tracks: 299, songs: 299, found: 280 } });
});

test('while an item syncs again, and when that fails, its last good sync stands', async () => {
    const state = openSyncState(PLAYLISTS_STATE_FILE);
    state.record('a', emptyMissingLists(), { first_tracks: 299, songs: 299, found: 280 });
    state.settle([{ id: 'a' }]);
    const good = { synced_at: NOW.getTime(), first_tracks: 299, songs: 299, found: 280 };

    vi.advanceTimersByTime(HOUR);
    const { putLog, logError } = getNestedSyncLogsForType('playlists');
    const log = putLog('a', 'A');
    expect(await lastSyncs()).toEqual({ a: good });

    logError(log, 'Plex did not answer');
    expect(await lastSyncs()).toEqual({ a: { ...good, error: 'Plex did not answer', failed_at: NOW.getTime() + HOUR } });
});
