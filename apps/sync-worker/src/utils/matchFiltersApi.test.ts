import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/helpers/errors/generateError', async () => import('../../../web/src/helpers/errors/generateError'));

let dir: string;
const saved = () => join(dir, 'match-filters.json');

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'match-filters-'));
    vi.stubEnv('STORAGE_DIR', dir);
});
afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
});

async function save(body: unknown) {
    const { default: handler } = await import('../../../web/pages/api/plex/music-search-config/match-filters');
    let status = 200;
    const res = { status(n: number) { status = n;

        return res }, json() { return res }, setHeader() { return res }, end() { return res } };
    await handler({ method: 'POST', url: '/api/plex/music-search-config/match-filters', headers: {}, query: {}, body } as never, res as never);

    return status;
}

describe('saving match filters', () => {
    it.each([
        'artist:match AND title:match',
        'version:match',
        'duration:similarity>=0.65',
        'artist:match AND title:match AND duration:similarity>=0.65 AND version:match',
        'artistWithTitle:similarity>=0.9 AND duration:similarity>=0.65'
    ])('saves %s', async expression => {
        expect(await save([expression])).toBe(200);
        expect(JSON.parse(readFileSync(saved(), 'utf8'))).toEqual([expression]);
    });

    it.each([
        'bogus:match',
        'durations:match',
        'versionx:match'
    ])('refuses %s and writes nothing', async expression => {
        expect(await save([expression])).toBe(400);
        expect(existsSync(saved())).toBe(false);
    });
});
