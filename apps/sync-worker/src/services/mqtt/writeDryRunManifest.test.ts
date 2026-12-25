import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { writeDryRunManifest } from './writeDryRunManifest';

const dir = mkdtempSync(join(tmpdir(), 'mqtt-dry-run-'));
afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    rmSync(dir, { recursive: true, force: true });
});

it('keeps the user name and password in the broker address out of the file', () => {
    vi.stubEnv('STORAGE_DIR', dir);
    vi.spyOn(console, 'log').mockReturnValue();
    const written = ['mqtt://ha:p@ss@192.168.1.100:1883', 'mqtt://192.168.1.100:1883'].map(brokerUrl => {
        writeDryRunManifest(
            { brokerUrl, topicPrefix: 'spotify_to_plex', discoveryPrefix: 'homeassistant' },
            [],
            { list: [], discoveryTopic: '', stateTopic: '' },
            { removedIds: [], removedCount: 0 },
            { totalProcessed: 0, successCount: 0, errorCount: 0, categoriesCount: 0, byType: { playlists: 0, albums: 0, 'plex-media': 0 } }
        );

        return JSON.parse(readFileSync(join(dir, 'mqtt_dry_run_manifest.json'), 'utf8')).config.brokerUrl;
    });

    expect(written).toEqual(['mqtt://192.168.1.100:1883', 'mqtt://192.168.1.100:1883']);
});
