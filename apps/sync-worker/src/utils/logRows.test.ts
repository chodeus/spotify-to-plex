import type { SyncLog } from '@spotify-to-plex/shared-types/common/sync';
import type { LidarrSyncLog } from '@spotify-to-plex/shared-types/lidarr/LidarrSyncLog';
import type { SlskdSyncLog } from '@spotify-to-plex/shared-types/slskd/SlskdSyncLog';
import { runExclusive } from '@spotify-to-plex/shared-utils/utils/syncLock';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import logsHandler from '../../../web/pages/api/logs';
import listsHandler from '../../../web/pages/api/missing-lists';
import partsHandler from '../../../web/pages/api/sync/parts';
import { duration, itemRow, lidarrRow, partRow, slskdRow } from '../../../web/src/helpers/logRows';

vi.mock('@/helpers/errors/generateError', async () => import('../../../web/src/helpers/errors/generateError'));
vi.mock('@/helpers/runningParts', async () => import('../../../web/src/helpers/runningParts'));

const NOW = new Date('2026-12-24T10:00:00');
const START = new Date('2026-12-24T02:00:00').getTime();
const log = (rest: Partial<SyncLog> = {}): SyncLog => ({ id: 'a', title: 'Drones', start: START, end: START + 4000, ...rest });

describe('the rows of the logs', () => {
    it('writes how long a run took', () => {
        expect([900, 41_000, 60_000, 483_000, 3_600_000, 7_500_000].map(ms => duration(ms))).toEqual(['0s', '41s', '1m 0s', '8m 3s', '1h 0m', '2h 5m']);
    });

    it('says of a part how its last run went, also when it is switched off now', () => {
        const run = { type: 'albums' as const, start: START, end: START + 5000, status: 'success' as const };
        const row = (part: object) => partRow('albums', { ready: true, auto: true, running: false, ...part }, NOW);

        expect(row({ run, ready: false })).toEqual({ id: 'albums', title: 'Albums', kind: 'ok', word: 'Success', start: START, end: START + 5000, note: undefined });
        expect(row({ run, problem: '1 album did not sync.' })).toMatchObject({ kind: 'error', word: 'Error', note: '1 album did not sync.' });
        expect(row({ run: { ...run, status: 'error', error: 'Plex did not answer.' }, problem: '1 album did not sync.' })).toMatchObject({ kind: 'error', word: 'Error', note: 'Plex did not answer.' });
        expect(row({ run: { ...run, end: undefined, status: 'running' } })).toMatchObject({ kind: 'warning', word: 'Did not finish' });
        expect(row({ run: { ...run, end: undefined, status: 'running' }, running: true })).toMatchObject({ kind: 'running', word: 'Running' });
        expect(row({})).toMatchObject({ kind: 'off', word: 'Never run', start: undefined });
    });

    it('says of an item what its last sync did', () => {
        expect(itemRow(log(), false)).toEqual({ id: 'a', title: 'Drones', start: START, end: START + 4000, kind: 'ok', word: 'Success' });
        expect(itemRow(log({ error: 'Spotify did not return this playlist.' }), false)).toMatchObject({ kind: 'error', word: 'Error', note: 'Spotify did not return this playlist.' });
        expect(itemRow(log({ first_tracks: 300 }), false)).toMatchObject({ kind: 'warning', word: 'First 300', note: expect.stringContaining('First 300 tracks only.') });
        expect(itemRow(log({ songs: 293, found: 277 }), false)).toMatchObject({ kind: 'ok', word: 'Success', note: '277 of 293 songs found (94%)' });
        expect(itemRow(log({ first_tracks: 300, songs: 300, found: 300 }), false).note).toBe("First 300 tracks only. Apple's public page does not list the rest. All 300 songs found");
        expect(itemRow(log({ end: undefined }), true)).toMatchObject({ kind: 'running', word: 'Running' });
        expect(itemRow(log({ end: undefined }), false)).toMatchObject({ kind: 'warning', word: 'Did not finish' });
    });

    it('offers Harmony only for an album that MusicBrainz lacks', () => {
        const album: LidarrSyncLog = { id: '1', artist_name: 'Muse', album_name: 'Drones', spotify_album_id: '5Dgqy4bBg09Rdw7CQM545s', start: START, end: START + 1000, status: 'not_found', error: 'No MusicBrainz entry found' };

        expect(lidarrRow(album)).toMatchObject({ title: 'Muse - Drones', kind: 'warning', word: 'Not found', note: 'No MusicBrainz entry found', harmony: expect.stringContaining('5Dgqy4bBg09Rdw7CQM545s') });
        expect(lidarrRow({ ...album, musicbrainz_album_id: 'g1' }).harmony).toBeUndefined();
        expect(lidarrRow({ ...album, status: 'error' })).toMatchObject({ kind: 'error', word: 'Error', harmony: undefined });
        expect(lidarrRow({ ...album, status: 'success', error: 'Already in Lidarr' })).toMatchObject({ kind: 'ok', word: 'Success', note: undefined });
    });

    it('says of a song whether SLSKD has it', () => {
        const song: SlskdSyncLog = { id: '1', artist_name: 'Muse', track_name: 'Mercy', start: START, status: 'queued' };

        expect(slskdRow(song)).toMatchObject({ title: 'Muse - Mercy', kind: 'ok', word: 'Queued', note: undefined });
        expect(slskdRow({ ...song, status: 'not_found', error: 'No files matched' })).toMatchObject({ kind: 'warning', word: 'Not found', note: 'No files matched' });
    });
});

describe('the logs and lists as the pages get them', () => {
    let dir: string;
    const write = (file: string, content: unknown) => writeFileSync(join(dir, file), typeof content === 'string' ? content : JSON.stringify(content));
    const call = async (handler: unknown, method = 'GET') => {
        const answer: { status?: number; body?: any } = {};
        const res = { status: (code: number) => { answer.status = code;

            return res }, json: (body: unknown) => { answer.body = body;

            return res }, setHeader: () => res, end: () => res };
        await (handler as (req: object, res: object) => Promise<void>)({ method, url: '/', headers: {}, query: {} }, res);

        return answer;
    };
    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'logs-api-'));
        vi.stubEnv('STORAGE_DIR', dir);
    });
    afterEach(() => {
        vi.unstubAllEnvs();
        rmSync(dir, { recursive: true, force: true });
    });

    it('gives the newest 100 lines and how many there are', async () => {
        write('sync_log.json', { playlists: [log()] });
        write('lidarr_sync_log.json', Object.fromEntries(Array.from({ length: 120 }, (_, i) => [`k${i}`, { id: `k${i}`, start: i }])));
        const { status, body } = await call(logsHandler);

        expect(status).toBe(200);
        expect(body.items).toEqual({ users: [], albums: [], playlists: [log()], lidarr: [], mqtt: [], slskd: [] });
        expect(body.lidarr.total).toBe(120);
        expect(body.lidarr.rows).toHaveLength(100);
        expect(body.lidarr.rows.map(({ id }: { id: string }) => id).slice(0, 2)).toEqual(['k119', 'k118']);
        expect(body.slskd).toEqual({ rows: [], total: 0 });
    });

    it('gives every song that could not be sent, as the overview counts them', async () => {
        const songs = Array.from({ length: 120 }, (_, i) => [`k${i}`, { id: `k${i}`, start: START + i, status: i < 3 ? 'error' : 'queued' }]);
        write('slskd_sync_log.json', Object.fromEntries(songs));
        write('sync_type_log.json', { slskd: { type: 'slskd', start: START, end: START + 9000, status: 'success' } });
        const [{ body: logs }, { body: parts }] = await Promise.all([call(logsHandler), call(partsHandler)]);

        expect(partRow('slskd', parts.slskd, NOW).note).toBe('3 songs could not be sent.');
        expect(logs.slskd.rows.map(({ id }: { id: string }) => id).slice(0, 4)).toEqual(['k2', 'k1', 'k0', 'k119']);
    });

    it('tells which parts run, and is not cleared under a run, which would then read as never run', async () => {
        write('sync_log.json', { playlists: [log({ end: undefined })] });
        const during = await runExclusive('playlists', async () => ({ logs: await call(logsHandler), cleared: await call(logsHandler, 'DELETE') }));

        expect(during?.logs.body.running).toEqual(['playlists']);
        expect(during?.cleared).toEqual({ status: 409, body: { error: 'A sync is running (Playlists). Clear the logs when it is done.' } });
        const after = await call(logsHandler);
        expect(after.body).toMatchObject({ running: [], items: { playlists: [{ id: 'a' }] } });
    });

    it('says so when a log cannot be read, and does not show it as empty', async () => {
        write('sync_log.json', '{broken');
        await expect(call(logsHandler)).resolves.toMatchObject({ status: 400, body: { error: expect.stringContaining('sync_log.json') } });
    });

    it('clears the logs and nothing else', async () => {
        for (const file of ['sync_type_log.json', 'sync_log.json', 'lidarr_sync_log.json', 'slskd_sync_log.json', 'missing_tracks_spotify.txt', 'spotify_saved_items.json'])
            write(file, '{}');

        await expect(call(logsHandler, 'DELETE')).resolves.toMatchObject({ status: 200 });
        expect(readdirSync(dir).sort()).toEqual(['missing_tracks_spotify.txt', 'spotify_saved_items.json']);
    });

    it('gives the eight lists, an empty one as nothing', async () => {
        write('missing_tracks_spotify.txt', 'https://open.spotify.com/track/1\nhttps://open.spotify.com/track/2\n');
        write('missing_albums_lidarr.json', [{ artist_name: 'Muse' }]);
        write('missing_tracks_lidarr.json', []);
        const { body } = await call(listsHandler);
        const filled = body.filter(({ content }: { content: string }) => content !== '');

        expect(body).toHaveLength(8);
        expect(filled).toEqual([
            { title: 'Songs: Spotify links', content: 'https://open.spotify.com/track/1\nhttps://open.spotify.com/track/2' },
            { title: 'Albums for Lidarr (JSON)', content: '[\n  {\n    "artist_name": "Muse"\n  }\n]' }
        ]);
    });

    it('says so when a list cannot be read', async () => {
        write('missing_albums_slskd.json', '{broken');
        await expect(call(listsHandler)).resolves.toMatchObject({ status: 400 });
    });
});
