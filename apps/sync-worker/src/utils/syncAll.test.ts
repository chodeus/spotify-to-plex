import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Each sync records that it ran; users waits on `usersDone` when a test holds it
const ran: string[] = [];
let usersDone: Promise<void> = Promise.resolve();
const step = (name: string) => vi.fn(async () => { ran.push(name) });

vi.mock('../jobs/users', () => ({ syncUsers: vi.fn(async () => { await usersDone; ran.push('users') }) }));
vi.mock('../jobs/albums', () => ({ syncAlbums: step('albums') }));
vi.mock('../jobs/playlists', () => ({ syncPlaylists: step('playlists') }));
vi.mock('../jobs/lidarr', () => ({ syncLidarr: step('lidarr') }));
vi.mock('../jobs/mqtt', () => ({ syncMQTT: step('mqtt') }));
vi.mock('../jobs/slskd', () => ({ syncSlskd: step('slskd') }));

const { syncAll } = await import('../jobs/all');
const { syncAlbums } = await import('../jobs/albums');
const { syncUsers } = await import('../jobs/users');
const { isSyncRunning } = await import('@spotify-to-plex/shared-utils/utils/syncLock');

let storage: string;
let temp: string;
const automatic = (name: 'lidarr' | 'slskd', on = true) =>
    writeFileSync(join(storage, `${name}.json`), JSON.stringify({ enabled: true, url: 'http://test', auto_sync: on }));

describe('syncAll', () => {
    beforeEach(() => {
        storage = mkdtempSync(join(tmpdir(), 'sync-all-storage-'));
        temp = mkdtempSync(join(tmpdir(), 'sync-all-temp-'));
        vi.stubEnv('STORAGE_DIR', storage);
        // The lock lives in the temp directory: a test's own keeps it from meeting a real install's
        vi.stubEnv('TMPDIR', temp);
        automatic('lidarr');
        automatic('slskd');
        ran.length = 0;
        usersDone = Promise.resolve();
        vi.spyOn(console, 'log').mockImplementation(() => { /* expected */ });
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllEnvs();
        rmSync(storage, { recursive: true, force: true });
        rmSync(temp, { recursive: true, force: true });
    });

    it('runs every sync in turn', async () => {
        await expect(syncAll()).resolves.toBe(true);

        expect(ran).toEqual(['users', 'albums', 'playlists', 'lidarr', 'mqtt', 'slskd']);
    });

    it.each(['lidarr', 'slskd'] as const)('leaves %s out when its automatic sync is off', async name => {
        automatic(name, false);

        await expect(syncAll()).resolves.toBe(true);

        expect(ran).toEqual(['users', 'albums', 'playlists', 'lidarr', 'mqtt', 'slskd'].filter(step => step !== name));
    });

    // The real users sync, on an install with no Spotify credentials; `usersFile` is what spotify.json holds
    const withRealUsersSync = async (usersFile?: string) => {
        vi.stubEnv('SPOTIFY_API_CLIENT_ID', '');
        vi.stubEnv('SPOTIFY_API_CLIENT_SECRET', '');
        if (usersFile !== undefined)
            writeFileSync(join(storage, 'spotify.json'), usersFile);

        const users = await vi.importActual<typeof import('../jobs/users')>('../jobs/users');
        vi.mocked(syncUsers).mockImplementationOnce(users.syncUsers);
    };

    it.each([
        ['no Spotify user was ever connected', undefined],
        ['the last Spotify user was removed', '[]']
    ])('goes on to the other syncs when %s', async (_state, usersFile) => {
        await withRealUsersSync(usersFile);

        await expect(syncAll()).resolves.toBe(true);

        expect(ran).toEqual(['albums', 'playlists', 'lidarr', 'mqtt', 'slskd']);
        expect(console.log).toHaveBeenCalledWith('No Spotify user is connected; nothing to sync for users');
        expect(isSyncRunning('users')).toBe(false);
    });

    it.each([
        ['a Spotify user is connected', '[{"user":{"id":"listener","name":"Listener","sync":true}}]'],
        ['the list of Spotify users cannot be read', '{not json']
    ])('still stops at the users step for the missing credentials when %s', async (_state, usersFile) => {
        await withRealUsersSync(usersFile);

        await expect(syncAll()).rejects.toThrow('Missing environment variables: SPOTIFY_API_CLIENT_ID');

        expect(ran).toEqual([]);
    });

    // Between steps "all" holds no single sync's lock, so only its own keeps a second run out
    it('does not start a second run while the first is going', async () => {
        let finishUsers!: () => void;
        usersDone = new Promise<void>(resolve => { finishUsers = resolve });
        const first = syncAll();

        expect(isSyncRunning('all')).toBe(true);
        await expect(syncAll()).resolves.toBeUndefined();

        finishUsers();
        await expect(first).resolves.toBe(true);
        expect(ran).toEqual(['users', 'albums', 'playlists', 'lidarr', 'mqtt', 'slskd']);
        expect(isSyncRunning('all')).toBe(false);
    });

    it('frees the lock when a step fails', async () => {
        vi.mocked(syncAlbums).mockRejectedValueOnce(new Error('Plex unreachable'));

        await expect(syncAll()).rejects.toThrow('Plex unreachable');

        expect(isSyncRunning('all')).toBe(false);
        expect(ran).toEqual(['users']);
    });
});
