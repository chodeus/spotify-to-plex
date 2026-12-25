import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { removeDiscordWebhook, saveDiscordWebhook } from '@spotify-to-plex/plex-config/functions/discordWebhook';
import type { SyncType } from '@spotify-to-plex/shared-types/common/sync';
import { runExclusive } from '@spotify-to-plex/shared-utils/utils/syncLock';
import axios from 'axios';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { notify } from './notify';

const WEBHOOK = 'https://discord.com/api/webhooks/1/secret';
// Read once, when the first import needs it
vi.hoisted(() => { process.env.ENCRYPTION_KEY = 'a'.repeat(64) });

const GONE = 'Spotify did not find this playlist, and SpotifyScraper could not read it. If it does not open in Spotify either, it was deleted or made private. If it does open, the scraper log says why.';

let dir: string;
let post: ReturnType<typeof vi.spyOn<typeof axios, 'post'>>;
const write = (file: string, data: unknown) => { writeFileSync(join(dir, file), JSON.stringify(data)) };
const saved = (...ids: string[]) => { write('spotify_saved_items.json', ids.map(id => ({ type: 'spotify-playlist', uri: `spotify:playlist:${id}`, id, title: id, image: '', sync: true }))) };
const synced = (errors: Record<string, string | undefined>) => { write('sync_log.json', { playlists: Object.entries(errors).map(([id, error]) => ({ id, title: id, start: 1, end: 2, error })) }) };
const runs = (...failed: string[]) => { write('sync_type_log.json', Object.fromEntries(['playlists', 'lidarr', 'slskd', 'users'].map(type => [type, { type, start: 5, end: 6, status: failed.includes(type) ? 'error' : 'success', error: failed.includes(type) ? `${type} is down. Try later.` : undefined }]))) };

const unsent = (type: 'lidarr' | 'slskd', start: number, names: string[]) => { write(`${type}_sync_log.json`, Object.fromEntries([...names, 'of a run before'].map((name, i) => [`${start}${i}-${name}`, { id: `${start}${i}-${name}`, artist_name: 'X', album_name: name, track_name: name, status: 'error', start: i < names.length ? start : 1 }]))) };

const MAIN: SyncType[] = ['users', 'albums', 'playlists'];

/** What Discord got after a run of these parts, as [title, ...lines]; undefined when nothing. */
async function told(parts = MAIN) {
    post.mockClear();
    await notify(parts);
    const { title, description } = (post.mock.calls[0]?.[1] as any)?.embeds[0] ?? {};

    return title && [title, ...description.split('\n\n')[0].split('\n')];
}

beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'notify-'));
    vi.stubEnv('STORAGE_DIR', dir);
    post = vi.spyOn(axios, 'post').mockResolvedValue({});
    await saveDiscordWebhook(WEBHOOK);
    saved('Dad', 'Gym');
    runs();
});
afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
});

it('tells a problem once, a new one beside it alone, and one that comes back again', async () => {
    synced({ Dad: GONE, Gym: undefined });
    const dad = '• **Dad**: Spotify did not find this playlist, and SpotifyScraper could not read it.';
    expect(await told()).toEqual(['1 new sync problem', dad]);
    expect(await told()).toBeUndefined();

    synced({ Dad: GONE, Gym: 'Plex refused it.' });
    expect(await told()).toEqual(['1 new sync problem', '• **Gym**: Plex refused it.']);

    synced({ Dad: undefined, Gym: 'Plex refused it.' });
    expect(await told()).toBeUndefined();
    synced({ Dad: GONE, Gym: 'Plex refused it.' });
    expect(await told()).toEqual(['1 new sync problem', dad]);
});

it('tells it after the next run when Discord did not get it', async () => {
    synced({ Dad: GONE });
    post.mockRejectedValueOnce(new Error('down'));
    await expect(notify(MAIN)).rejects.toThrow('Discord could not be reached.');

    expect(await told()).toHaveLength(2);
});

it('forgets a solved problem, and keeps a new one to tell, when Discord did not get the message', async () => {
    synced({ Dad: GONE });
    expect(await told()).toHaveLength(2);
    synced({ Dad: undefined, Gym: 'Plex refused it.' });
    post.mockRejectedValueOnce(new Error('down'));
    await expect(notify(MAIN)).rejects.toThrow('Discord could not be reached.');

    synced({ Dad: GONE, Gym: 'Plex refused it.' });
    expect(await told()).toEqual(['2 new sync problems', expect.stringContaining('Dad'), expect.stringContaining('Gym')]);
    expect(await told()).toBeUndefined();
});

it('tells a failed run, and what could not be sent, once, and only after the run of that part', async () => {
    synced({});
    runs('lidarr');
    unsent('lidarr', 5, ['A', 'B']);
    expect(await told()).toBeUndefined();
    expect(await told(['lidarr'])).toEqual(['2 new sync problems', '• **Lidarr**: lidarr is down.', '• **Lidarr**: 2 albums could not be sent.']);
    expect(await told()).toBeUndefined();
    expect(await told(['lidarr'])).toBeUndefined();
});

it('tells what newly could not be sent beside what still cannot', async () => {
    synced({});
    unsent('slskd', 5, ['A']);
    expect(await told(['slskd'])).toEqual(['1 new sync problem', '• **SLSKD**: 1 song could not be sent.']);

    // Another night: its log has other ids for the same song
    unsent('slskd', 7, ['A', 'B', 'C']);
    expect(await told(['slskd'])).toEqual(['1 new sync problem', '• **SLSKD**: 2 songs could not be sent.']);
    expect(await told(['slskd'])).toBeUndefined();
});

it('tells an album that could not be sent beside a told one of the same name', async () => {
    synced({});
    const failed = (...ids: string[]) => { write('lidarr_sync_log.json', Object.fromEntries(ids.map(id => [id, { id, artist_name: 'Weezer', album_name: 'Weezer', spotify_album_id: id, status: 'error', start: 5 }]))) };
    failed('blue');
    expect(await told(['lidarr'])).toEqual(['1 new sync problem', '• **Lidarr**: 1 album could not be sent.']);
    failed('blue', 'green');
    expect(await told(['lidarr'])).toEqual(['1 new sync problem', '• **Lidarr**: 1 album could not be sent.']);
    expect(await told(['lidarr'])).toBeUndefined();
});

it('tells that an account stopped working after a playlist of it that could not be added', async () => {
    const account = (error: string) => { write('sync_log.json', { users: [{ id: 'd', title: 'Dean', start: 1, error }] }) };
    account('1 of the playlists and albums played could not be added. https://open.spotify.com/playlist/x: it is gone');
    expect(await told()).toEqual(['1 new sync problem', '• **Dean**: 1 of the playlists and albums played could not be added.']);
    account('2 of the playlists and albums played could not be added. https://open.spotify.com/playlist/x: it is gone');
    expect(await told()).toBeUndefined();

    account('Spotify could not be reached, or it no longer accepts this account. If this stays, connect the account again on the Sources page.');
    expect(await told()).toEqual(['1 new sync problem', '• **Dean**: Spotify could not be reached, or it no longer accepts this account.']);
});

it('does not tell a song again after a night when the whole run failed', async () => {
    synced({});
    unsent('slskd', 5, ['A']);
    expect(await told(['slskd'])).toHaveLength(2);

    // The failed run left the log of the night before
    unsent('slskd', 1, ['A']);
    runs('slskd');
    expect(await told(['slskd'])).toEqual(['1 new sync problem', '• **SLSKD**: slskd is down.']);

    runs();
    unsent('slskd', 7, ['A']);
    expect(await told(['slskd'])).toBeUndefined();
});

it('tells a run that was cut short, and leaves out one that still runs', async () => {
    synced({});
    write('sync_type_log.json', { slskd: { type: 'slskd', start: 5, status: 'running' } });
    await runExclusive('slskd', async () => { expect(await told(['slskd'])).toBeUndefined() });

    expect(await told(['slskd'])).toEqual(['1 new sync problem', '• **SLSKD**: The run did not finish.']);
});

it('tells what is still open to a channel that is new', async () => {
    synced({ Dad: GONE });
    expect(await told()).toHaveLength(2);
    await saveDiscordWebhook('https://discord.com/api/webhooks/2/other');
    expect(await told()).toHaveLength(2);

    await removeDiscordWebhook();
    expect(existsSync(join(dir, 'notified_problems.json'))).toBe(false);
});

it('does not tell a playlist again because SLSKD ended while the main sync had cleared its result', async () => {
    synced({ Dad: GONE });
    expect(await told()).toHaveLength(2);
    synced({ Dad: undefined });
    expect(await told(['slskd'])).toBeUndefined();
    synced({ Dad: GONE });

    expect(await told()).toBeUndefined();
});

it('tells the accounts of a failed run by name, not the run beside them', async () => {
    runs('users');
    write('sync_log.json', { users: [{ id: 'd', title: 'Dean', start: 1, error: 'Connect it again.' }] });

    expect(await told()).toEqual(['1 new sync problem', '• **Dean**: Connect it again.']);
});

it('posts to the saved webhook, which is saved encrypted in a file that only the app can read', async () => {
    synced({ Dad: GONE });
    await told();

    expect(post.mock.calls[0]?.[0]).toBe(WEBHOOK);
    expect(readFileSync(join(dir, 'notifications.json'), 'utf8')).not.toMatch(/discord\.com|secret/);
    expect(statSync(join(dir, 'notifications.json')).mode.toString(8)).toBe('100600');
});

it('counts what does not fit', async () => {
    const ids = Array.from({ length: 12 }, (_v, i) => `p${i}`);
    saved(...ids);
    synced(Object.fromEntries(ids.map(id => [id, 'Gone.'])));
    const message = await told();

    expect(message).toHaveLength(12);
    expect([message[0], message.at(-1)]).toEqual(['12 new sync problems', 'and 2 more']);
});

it.each([['no address was ever saved', false], ['it was turned off', true]])('sends nothing when %s', async (_case, turnedOff) => {
    rmSync(join(dir, 'notifications.json'));
    if (turnedOff)
        await removeDiscordWebhook();

    synced({ Dad: GONE });
    expect(await told()).toBeUndefined();
});

it('says so when the address was saved with another key, and never saves one without a key', async () => {
    vi.resetModules();
    vi.stubEnv('ENCRYPTION_KEY', 'b'.repeat(64));
    const other = await import('./notify');
    await expect(other.notify(MAIN)).rejects.toThrow('another ENCRYPTION_KEY');

    rmSync(join(dir, 'notifications.json'));
    vi.resetModules();
    vi.stubEnv('ENCRYPTION_KEY', '');
    const { saveDiscordWebhook: saveWithoutKey } = await import('@spotify-to-plex/plex-config/functions/discordWebhook');
    await expect(saveWithoutKey(WEBHOOK)).rejects.toThrow();
    expect(existsSync(join(dir, 'notifications.json'))).toBe(false);
});
