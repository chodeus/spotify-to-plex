import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearSyncTypeLogs } from './clearSyncTypeLogs';
import { getNestedSyncLogsForType } from './getNestedSyncLogsForType';

let dir: string;
beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'sync-logs-'));
    vi.stubEnv('STORAGE_DIR', dir);
});
afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
});

it('keeps the entries of two jobs that run at the same time', () => {
    const playlists = getNestedSyncLogsForType('playlists');
    const first = playlists.putLog('p1', 'Late Night Jazz');
    const users = getNestedSyncLogsForType('users');
    playlists.logError(first, 'gone');
    users.logError(users.putLog('u1', 'Dean'), 'refused');
    playlists.logComplete(playlists.putLog('p2', 'Road Trip'));
    clearSyncTypeLogs('mqtt');

    const logs = JSON.parse(readFileSync(join(dir, 'sync_log.json'), 'utf8'));
    expect(logs.playlists).toMatchObject([{ id: 'p1', error: 'gone' }, { id: 'p2', end: expect.any(Number) }]);
    expect(logs.users).toMatchObject([{ id: 'u1', error: 'refused' }]);
});
