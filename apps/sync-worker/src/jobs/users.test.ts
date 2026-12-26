import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import axios from 'axios';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => { process.env.ENCRYPTION_KEY = '0'.repeat(64) });
const { encrypt } = await import('@spotify-to-plex/shared-utils/security/encrypt');
const { syncUsers } = await import('./users');

const HOUR = 60 * 60 * 1000;
const ALBUM = '5Dgqy4bBg09Rdw7CQM545s';
const token = (name: string) => ({ access_token: encrypt(name), refresh_token: encrypt(`${name}-refresh`), expires_in: 3600, token_type: 'Bearer' });
const account = (id: string, expiresIn = HOUR) => ({ user: { id, name: `${id} name`, label: `${id} label`, sync: true, recentContext: true }, access_token: token(id), expires_at: Date.now() + expiresIn });
const album = (id: string) => ({ id, name: 'Drones', images: [{ url: 'https://i.scdn.co/image/drones' }], artists: [{ name: 'Muse' }], tracks: { total: 1, items: [{ id: 't1', name: 'Dead Inside', artists: [{ name: 'Muse' }], duration_ms: 1 }] } });

let dir: string;
/** What each account played, by the uri of where from; an account that is not here gets Spotify's 401. */
let played: Record<string, (string | undefined)[]>;
const read = (file: string) => JSON.parse(readFileSync(join(dir, file), 'utf8'));
const connect = (...accounts: object[]) => { writeFileSync(join(dir, 'spotify.json'), JSON.stringify(accounts)) };
const run = () => read('sync_type_log.json').users;
const accounts = () => read('sync_log.json').users.map(({ id, title, error }: Record<string, string>) => ({ id, title, error }));
const saved = () => read('spotify_saved_items.json').map(({ uri }: { uri: string }) => uri);

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'users-job-'));
    vi.stubEnv('STORAGE_DIR', dir);
    vi.stubEnv('SPOTIFY_API_CLIENT_ID', 'id');
    vi.stubEnv('SPOTIFY_API_CLIENT_SECRET', 'secret');
    writeFileSync(join(dir, 'spotify_saved_items.json'), '[]');
    vi.spyOn(console, 'error').mockReturnValue(undefined);
    vi.spyOn(console, 'log').mockReturnValue(undefined);
    // Spotify's token endpoint and its scraper are asked with axios, its web API with fetch
    vi.spyOn(axios, 'post').mockRejectedValue(new Error('invalid_grant'));
    vi.stubGlobal('fetch', async (url: string, { headers }: { headers: Record<string, string> }) => {
        const contexts = played[(headers.Authorization ?? '').replace('Bearer ', '')];
        if (!contexts)
            return Response.json({ error: { status: 401, message: 'The access token expired' } }, { status: 401 });

        if (url.includes('/me/player/recently-played'))
            return Response.json({ items: contexts.map(uri => ({ track: { id: 't1' }, context: uri ? { type: uri.split(':')[1], uri } : null })) });

        return url.includes(`/albums/${ALBUM}`) ? Response.json(album(ALBUM)) : Response.json({ error: { status: 404 } }, { status: 404 });
    });
});
afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
});

it('adds what an account played, and leaves out what is no playlist or album', async () => {
    connect(account('dean'));
    played = { dean: [`spotify:album:${ALBUM}`, 'spotify:artist:12Chz98pHFMPJEknJQMWvI', undefined, `spotify:album:${ALBUM}`] };
    await syncUsers();

    expect(run()).toMatchObject({ status: 'success' });
    expect(accounts()).toEqual([{ id: 'dean', title: 'dean name', error: undefined }]);
    expect(read('spotify_saved_items.json')).toEqual([{ type: 'spotify-album', uri: `spotify:album:${ALBUM}`, id: ALBUM, title: 'Drones', image: 'https://i.scdn.co/image/drones', sync: true, sync_interval: '0', label: 'dean label', user: 'dean', played: true }]);
});

it('says which account failed and why, syncs the others, and does not throw: that would stop "Sync now"', async () => {
    connect(account('refused'), account('expired', -HOUR), account('dean'));
    played = { dean: [`spotify:album:${ALBUM}`] };
    await syncUsers();

    expect(run()).toMatchObject({ status: 'error', error: expect.stringMatching(/^refused name: .+ expired name: .+connect the account again on the Sources page\.$/) });
    expect(accounts()).toEqual([
        { id: 'refused', title: 'refused name', error: expect.any(String) },
        { id: 'expired', title: 'expired name', error: expect.stringContaining('no longer accepts this account') },
        { id: 'dean', title: 'dean name', error: undefined }
    ]);
    expect(saved()).toEqual([`spotify:album:${ALBUM}`]);
});

it('logs on the account what it played and could not be added, and adds the rest', async () => {
    connect(account('dean'));
    played = { dean: ['spotify:album:gone', `spotify:album:${ALBUM}`] };
    await syncUsers();

    expect(run()).toMatchObject({ status: 'success' });
    expect(accounts()).toEqual([{ id: 'dean', title: 'dean name', error: '1 of the playlists and albums played could not be added. https://open.spotify.com/album/gone: Spotify has no album at this link. It may have been removed.' }]);
    expect(saved()).toEqual([`spotify:album:${ALBUM}`]);
});

it.each([['without "Recently played"', { sync: true }], ['with its automatic sync off', { sync: false, recentContext: true }]])('asks nothing of an account %s', async (_which, choices) => {
    connect({ ...account('dean'), user: { id: 'dean', name: 'dean name', ...choices } });
    played = {};
    await syncUsers();

    expect(run()).toMatchObject({ status: 'success' });
    expect(accounts()).toEqual([]);
});

it('forgets the error of an account that was removed since, and keeps the other logs', async () => {
    connect(account('refused'));
    played = {};
    await syncUsers();
    expect(run()).toMatchObject({ status: 'error' });
    writeFileSync(join(dir, 'sync_type_log.json'), JSON.stringify({ ...read('sync_type_log.json'), albums: { type: 'albums', start: 1, status: 'success' } }));

    connect();
    await syncUsers();
    expect(read('sync_type_log.json')).toEqual({ albums: { type: 'albums', start: 1, status: 'success' } });
    expect(accounts()).toEqual([]);
});
