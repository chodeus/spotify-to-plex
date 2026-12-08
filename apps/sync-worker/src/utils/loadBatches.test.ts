import { describe, expect, it } from 'vitest';

// The playlist page's helper: the web app has no test runner of its own
const { loadBatches } = await import('../../../web/src/helpers/plex/loadBatches');

const ids = (items: { id: string }[]) => items.map(item => item.id);
const listing = (...listed: string[]) => listed.map(id => ({ id }));

describe('loadBatches', () => {
    it('asks for a track listed in two batches only in the first, and still lists it in both', () => {
        const batches = loadBatches(listing('a', 'b', 'c', 'd', 'e', 'f', 'a', 'g'), 5);

        expect(batches.map(batch => ids(batch.ask))).toEqual([['a', 'b', 'c', 'd', 'e'], ['f', 'g']]);
        expect(batches.map(batch => ids(batch.listed))).toEqual([['a', 'b', 'c', 'd', 'e'], ['f', 'a', 'g']]);
    });

    it('asks for a track listed twice in one batch once', () => {
        const [batch] = loadBatches(listing('a', 'a', 'b'), 5);

        expect(ids(batch?.ask ?? [])).toEqual(['a', 'b']);
        expect(ids(batch?.listed ?? [])).toEqual(['a', 'a', 'b']);
    });

    it('keeps a batch whose tracks were all asked for earlier, with nothing to ask', () => {
        const batches = loadBatches(listing('a', 'b', 'a', 'b'), 2);

        expect(batches.map(batch => ids(batch.ask))).toEqual([['a', 'b'], []]);
        expect(batches.map(batch => ids(batch.listed))).toEqual([['a', 'b'], ['a', 'b']]);
    });
});
