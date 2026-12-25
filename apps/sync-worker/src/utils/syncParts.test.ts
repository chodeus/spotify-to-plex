import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { SyncTypeLog } from '@spotify-to-plex/shared-types/common/sync';
import type { SavedItem } from '@spotify-to-plex/shared-types/spotify/SavedItem';
import { runExclusive } from '@spotify-to-plex/shared-utils/utils/syncLock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { latestResults, partAbout, partStatus, SYNC_PARTS } from '../../../web/src/helpers/syncParts';

vi.mock('@/helpers/errors/generateError', async () => import('../../../web/src/helpers/errors/generateError'));
vi.mock('@/helpers/runningParts', async () => import('../../../web/src/helpers/runningParts'));
vi.mock('@/helpers/syncProblem', async () => import('../../../web/src/helpers/syncProblem'));

const NOW = new Date(2026, 11, 24, 10, 30);
const at = (day: number, hour: number, minute: number) => new Date(2026, 11, day, hour, minute).getTime();
const log = (status: SyncTypeLog['status'], rest: Partial<SyncTypeLog> = {}): SyncTypeLog => ({ type: 'users', start: at(24, 3, 0), status, ...rest });
const status = (run?: SyncTypeLog, running = false, ready = true) => partStatus({ ready, auto: true, running, run }, NOW);

describe('the status of a part', () => {
    it('says when it last ran, or that it never did', () => {
        expect(status(log('success', { end: at(24, 3, 2) }))).toEqual({ kind: 'ok', text: 'Today, 03:02' });
        expect(status(log('success', { end: at(23, 23, 59) })).text).toBe('Yesterday, 23:59');
        expect(status()).toEqual({ kind: 'off', text: 'Never run' });
    });

    it('says that the last run failed, and why', () => {
        expect(status(log('error', { end: at(24, 3, 2), error: 'Dean: gone' }))).toEqual({ kind: 'error', text: 'Failed today, 03:02', detail: 'Dean: gone' });
    });

    it('is no success when the run went to its end but left something undone', () => {
        const run = log('success', { end: at(24, 3, 2) });
        expect(partStatus({ ready: true, auto: true, running: false, run, problem: '2 playlists did not sync.' }, NOW)).toEqual({ kind: 'error', text: 'Today, 03:02', detail: '2 playlists did not sync.' });
    });

    it('says how far a run is, and not from the log of the run before', () => {
        expect(status(log('running', { progress: { current: 3, total: 40 } }), true)).toEqual({ kind: 'running', text: 'Running, 3 of 40' });
        expect(status(log('success', { end: at(23, 3, 2) }), true).text).toBe('Running');
    });

    it('does not say that a run goes on after it was stopped', () => {
        expect(status(log('running'))).toEqual({ kind: 'warning', text: 'Did not finish' });
    });

    it('is not set up, whatever it did before', () => {
        expect(status(log('error', { error: 'gone' }), false, false)).toEqual({ kind: 'off', text: 'Not set up' });
    });
});

it('says what a part needs, and when the nightly sync leaves it out', () => {
    const lidarr = SYNC_PARTS.find(({ type }) => type === 'lidarr')!;
    expect(partAbout(lidarr, { ready: false, auto: false, running: false })).toBe('Missing albums to Lidarr. Turn on Lidarr in Settings, and set LIDARR_API_KEY.');
    expect(partAbout(lidarr, { ready: true, auto: false, running: false })).toBe('Missing albums to Lidarr. Only when you press Run: its automatic sync is off in Settings.');
    expect(partAbout(lidarr, { ready: true, auto: true, running: false })).toBe('Missing albums to Lidarr.');
});

describe('the latest results', () => {
    const item = (id: string, rest: Partial<SavedItem> = {}): SavedItem => ({ type: 'spotify-playlist', uri: `spotify:playlist:${id}`, id, title: id, image: '', sync: true, ...rest });

    it('puts what failed first, then the newest, and leaves out what never synced or is off', () => {
        const items = ['old', 'new', 'never', 'cut', 'failed'].map(id => item(id));
        const results = latestResults([...items, item('off', { sync: false })], {
            old: { synced_at: at(21, 3, 2) }, new: { synced_at: at(24, 3, 2) }, cut: { synced_at: at(23, 3, 0), first_tracks: 300 }, off: { synced_at: at(24, 4, 0) },
            failed: { synced_at: at(20, 3, 0), error: 'Spotify did not return this playlist.', failed_at: at(22, 3, 0) }
        }, NOW);

        expect(results.map(({ item: { id }, kind, note, when }) => [id, kind, when, note])).toEqual([
            ['failed', 'error', '22 Dec', 'Spotify did not return this playlist.'],
            ['new', 'ok', '03:02', undefined],
            ['cut', 'warning', 'Yesterday', "First 300 tracks only. Apple's public page does not list the rest."],
            ['old', 'ok', '21 Dec', undefined]
        ]);
    });
});

describe('GET /api/sync/parts', () => {
    let dir: string;
    const write = (file: string, data: unknown) => { writeFileSync(join(dir, file), JSON.stringify(data)) };
    const user = (rest: object) => [{ user: { id: 'u1', name: 'Dean', ...rest }, access_token: {}, expires_at: 0 }];

    async function parts() {
        const { default: handler } = await import('../../../web/pages/api/sync/parts');
        const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
        await handler({ method: 'GET', url: '/api/sync/parts', headers: {}, query: {} } as never, res as never);

        return { status: res.status.mock.calls[0]?.[0], body: res.json.mock.calls[0]?.[0] };
    }

    const ready = async () => {
        const { body } = await parts();

        return Object.entries(body as Record<string, { ready: boolean }>).flatMap(([type, part]) => part.ready ? [type] : []);
    };

    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'sync-parts-'));
        vi.stubEnv('STORAGE_DIR', dir);

        for (const name of ['LIDARR_API_KEY', 'SLSKD_API_KEY', 'MQTT_BROKER_URL'])
            vi.stubEnv(name, '');
    });
    afterEach(() => {
        vi.unstubAllEnvs();
        rmSync(dir, { recursive: true, force: true });
    });

    it('is ready with what each part needs, and only then', async () => {
        expect(await ready()).toEqual(['albums', 'playlists']);

        // One of the two switches of an older version: the job adds nothing for this account
        write('spotify.json', user({ sync: true }));
        write('lidarr.json', { enabled: true });
        write('slskd.json', { enabled: false });
        vi.stubEnv('SLSKD_API_KEY', 'key');
        expect(await ready()).toEqual(['albums', 'playlists']);

        write('lidarr.json', { enabled: false });
        write('slskd.json', { enabled: true });
        vi.stubEnv('LIDARR_API_KEY', 'key');
        vi.stubEnv('SLSKD_API_KEY', '');
        expect(await ready()).toEqual(['albums', 'playlists']);

        write('spotify.json', user({ sync: true, recentContext: true }));
        write('lidarr.json', { enabled: true });
        vi.stubEnv('SLSKD_API_KEY', 'key');
        vi.stubEnv('MQTT_BROKER_URL', 'mqtt://broker');
        expect(await ready()).toEqual(['users', 'albums', 'playlists', 'lidarr', 'slskd', 'mqtt']);
    });

    it('tells a run that goes on from one that was stopped', async () => {
        const playlists = { type: 'playlists', start: 1, status: 'running' };
        write('sync_type_log.json', { playlists });
        const { body: after } = await parts();
        expect(after.playlists).toEqual({ ready: true, auto: true, running: false, run: playlists });

        const during = await runExclusive('playlists', parts);
        expect(during?.body.playlists).toEqual({ ready: true, auto: true, running: true, run: playlists });
        expect(during?.body.albums).toEqual({ ready: true, auto: true, running: false, run: undefined });

        // Switched off while it ran
        const switchedOff = await runExclusive('lidarr', parts);
        expect(switchedOff?.body.lidarr).toMatchObject({ ready: false, running: true });
    });

    it('shows why the accounts could not be read, also with “Recently played” off', async () => {
        write('spotify.json', user({ sync: false }));
        const users = { type: 'users', start: 1, end: 2, status: 'error', error: 'gone' };
        write('sync_type_log.json', { users });
        const { body: failed } = await parts();
        expect(failed.users).toMatchObject({ ready: true, run: users });

        write('sync_type_log.json', { users: { ...users, status: 'success' } });
        const { body: went } = await parts();
        expect(went.users).toMatchObject({ ready: false });
    });

    it('says what a run left undone although it went to its end', async () => {
        const failed = (id: string, error?: string) => ({ id, title: id, start: 5, end: 6, error });
        const saved = (id: string, sync: boolean) => ({ type: 'spotify-playlist', uri: `spotify:playlist:${id}`, id, title: id, image: '', sync });
        write('spotify_saved_items.json', [saved('a', true), saved('b', true), saved('c', true), saved('off', false)]);
        write('sync_log.json', {
            users: [failed('Dean', 'One playlist could not be read.'), failed('Faye')], albums: [], mqtt: [failed('m', 'gone')], lidarr: [], slskd: [],
            playlists: [failed('a', 'gone'), failed('b', 'gone'), failed('c'), failed('off', 'gone'), failed('removed', 'gone')]
        });
        const sent = (start: number, state: string) => ({ id: `${start}`, artist_name: 'x', start, status: state, error: 'gone' });
        write('sync_type_log.json', { lidarr: { type: 'lidarr', start: 5, end: 9, status: 'success' }, slskd: { type: 'slskd', start: 5, end: 9, status: 'success' } });
        write('lidarr_sync_log.json', { x: sent(6, 'error'), y: sent(7, 'not_found'), z: sent(8, 'success') });
        // Of the run before: the last one had nothing to send, and leaves the log
        write('slskd_sync_log.json', { x: sent(4, 'error') });
        const { body } = await parts();

        expect(Object.entries(body as Record<string, { problem?: string }>).map(([type, { problem }]) => [type, problem])).toEqual([
            ['users', 'Dean: One playlist could not be read.'],
            ['albums', undefined],
            ['playlists', '2 playlists did not sync.'],
            ['lidarr', '1 album could not be sent.'],
            ['slskd', undefined],
            ['mqtt', '1 item did not sync.']
        ]);
    });

    it('says whether the nightly sync includes Lidarr and SLSKD', async () => {
        write('lidarr.json', { enabled: true, auto_sync: true });
        const { body: first } = await parts();
        expect(first).toMatchObject({ lidarr: { auto: true }, slskd: { auto: false }, playlists: { auto: true } });
        write('lidarr.json', { enabled: true, auto_sync: false });
        write('slskd.json', { enabled: true, auto_sync: true });
        const { body: second } = await parts();
        expect(second).toMatchObject({ lidarr: { auto: false }, slskd: { auto: true } });
    });

    it('answers with an error, not with "not set up", when a settings file is broken', async () => {
        writeFileSync(join(dir, 'lidarr.json'), '{broken');
        const { status: answered } = await parts();
        expect(answered).toBe(400);
    });
});
