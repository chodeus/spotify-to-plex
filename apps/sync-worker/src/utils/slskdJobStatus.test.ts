import axios from 'axios';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { syncSlskd } from '../jobs/slskd';

let dir: string;

const syncStatus = () => JSON.parse(readFileSync(join(dir, 'sync_type_log.json'), 'utf8')).slskd;
const settings = (url = 'http://slskd.test') => writeFileSync(join(dir, 'slskd.json'), JSON.stringify({ enabled: true, url, allowed_extensions: ['flac'], search_timeout: 5, max_results: 30, download_attempts: 3, auto_sync: true }));

// A disabled job never starts, so it has no status to settle
describe('syncSlskd status', () => {
    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'slskd-status-'));
        process.env.STORAGE_DIR = dir;
        process.env.SLSKD_API_KEY = 'fake-key';
        vi.spyOn(console, 'log').mockImplementation(() => { /* expected */ });
    });

    afterEach(() => {
        vi.restoreAllMocks();
        rmSync(dir, { recursive: true, force: true });
        delete process.env.STORAGE_DIR;
        delete process.env.SLSKD_API_KEY;
    });

    it('completes when there is nothing to search for', async () => {
        settings();

        await syncSlskd();

        expect(syncStatus().status).toBe('success');
    });

    it('errors when no slskd URL is set', async () => {
        settings('');

        await syncSlskd();

        expect(syncStatus()).toMatchObject({ status: 'error', error: 'SLSKD URL not configured' });
    });

    it('errors when the API key is missing', async () => {
        settings();
        delete process.env.SLSKD_API_KEY;

        await syncSlskd();

        expect(syncStatus()).toMatchObject({ status: 'error', error: 'SLSKD_API_KEY not set' });
    });

    it('errors when a missing list cannot be read', async () => {
        settings();
        writeFileSync(join(dir, 'missing_tracks_slskd.json'), '{ not json');

        await expect(syncSlskd()).rejects.toThrow('Failed to parse missing_tracks_slskd.json');

        expect(syncStatus()).toMatchObject({ status: 'error', error: 'Failed to parse missing_tracks_slskd.json' });
    });

    it('logs a song that slskd did not search for as an error, not as not found', async () => {
        settings();
        writeFileSync(join(dir, 'missing_tracks_slskd.json'), JSON.stringify([{ artist_name: 'Some Band', track_name: 'Some Song', album_name: 'Some Album' }]));
        vi.spyOn(console, 'error').mockImplementation(() => { /* expected */ });
        vi.spyOn(axios, 'create').mockReturnValue({ post: vi.fn().mockRejectedValue(new Error('slskd is down')) } as never);

        await syncSlskd();

        const [log] = Object.values(JSON.parse(readFileSync(join(dir, 'slskd_sync_log.json'), 'utf8')));
        expect(log).toMatchObject({ status: 'error', error: 'SLSKD did not answer every search' });
    });
});
