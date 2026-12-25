import { beforeEach, expect, it } from 'vitest';
import { DEFAULT_MATCH_FILTERS } from '../config/default-config';
import { search } from './search';
import { setMusicSearchConfig } from './setMusicSearchConfig';

const wanted = { id: 'wanted', artist: '宇多田ヒカル', title: '桜流し' };

beforeEach(() => setMusicSearchConfig({
    matchFilters: DEFAULT_MATCH_FILTERS,
    textProcessing: { filterOutWords: [], filterOutQuotes: [], cutOffSeparators: [] },
    searchApproaches: [],
    options: { enableCaching: false, maxCacheSize: 0, debugMode: false }
}));

it('finds a song with a Japanese name, and no other song', () => {
    const found = search(wanted, [
        { id: 'other artist', artist: '米津玄師', title: '感電' },
        { id: 'other song', artist: '宇多田ヒカル', title: '花束を君に' },
        { id: 'the song', artist: '宇多田ヒカル', title: '桜流し' }
    ]);

    expect(found.map(({ id }) => id)).toEqual(['the song']);
});
