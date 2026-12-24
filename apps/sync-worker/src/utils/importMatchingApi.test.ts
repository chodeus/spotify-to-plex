import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('@/helpers/errors/generateError', async () => import('../../../web/src/helpers/errors/generateError'));

const matchFilters = ['artist:match AND title:match'];
const textProcessing = { filterOutWords: ['remix'], filterOutQuotes: [], cutOffSeparators: ['('] };
const searchApproaches = [{ id: 'normal' }];

let dir: string;

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'import-matching-'));
    vi.stubEnv('STORAGE_DIR', dir);
});
afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
});

async function importFile(body: unknown) {
    const { default: handler } = await import('../../../web/pages/api/plex/music-search-config/import');
    const json = vi.fn();
    const status = vi.fn(() => ({ json }));
    await handler({ method: 'POST', url: '/api/plex/music-search-config/import', body } as never, { status } as never);

    return [status.mock.calls[0], json.mock.calls[0]].flat();
}

it('saves every part of an exported file', async () => {
    expect(await importFile({ matchFilters, textProcessing, searchApproaches, version: '2.0.0' })).toEqual([200, { ok: true }]);
    const saved = ['match-filters', 'text-processing', 'search-approaches'].map(name => JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8')));
    expect(saved).toEqual([matchFilters, textProcessing, searchApproaches]);
});

it('leaves a part that the file does not hold as it is', async () => {
    expect(await importFile({ matchFilters })).toEqual([200, { ok: true }]);
    expect(readdirSync(dir)).toEqual(['match-filters.json']);
});

it.each([
    [{ matchFilters, textProcessing, searchApproaches: [] }, 'The search approaches in this file are not valid'],
    [{ matchFilters, textProcessing: { filterOutWords: [] } }, 'The text processing in this file is not valid'],
    [{ textProcessing, matchFilters: ['artist:match', 'title'] }, 'Match filters: Rule 2 does not say how to compare everything in it'],
    [{ version: '2.0.0' }, 'There are no matching settings in this file'],
    [undefined, 'There are no matching settings in this file']
])('saves nothing of %j', async (body, error) => {
    expect(await importFile(body)).toEqual([400, { error }]);
    expect(readdirSync(dir)).toEqual([]);
});
