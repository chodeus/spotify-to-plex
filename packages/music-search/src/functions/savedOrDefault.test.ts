import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DEFAULT_MATCH_FILTERS, DEFAULT_SEARCH_APPROACHES, DEFAULT_TEXT_PROCESSING } from '../config/default-config';
import { getMatchFilters } from './getMatchFilters';
import { getSearchApproaches } from './getSearchApproaches';
import { getTextProcessing } from './getTextProcessing';

const CONFIGS = [
    ['match-filters.json', getMatchFilters, DEFAULT_MATCH_FILTERS],
    ['text-processing.json', getTextProcessing, DEFAULT_TEXT_PROCESSING],
    ['search-approaches.json', getSearchApproaches, DEFAULT_SEARCH_APPROACHES]
] as const;

let dir: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'music-search-')) });
afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
    vi.restoreAllMocks();
});

it.each(CONFIGS)('writes the defaults to a missing %s before it answers with them', async (file, get, defaults) => {
    expect(await get(dir)).toEqual(defaults);
    expect(JSON.parse(readFileSync(join(dir, file), 'utf8'))).toEqual(defaults);
});

it.each(CONFIGS)('answers with the defaults when %s cannot be written, and says so', async (file, get, defaults) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => { /* expected */ });
    // A file where the folder should be
    const blocked = join(dir, 'storage');
    writeFileSync(blocked, '');

    expect(await get(join(blocked, 'config'))).toEqual(defaults);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(`Could not save the default ${file}`));
    expect(existsSync(join(blocked, 'config'))).toBe(false);
});
