import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_MATCH_FILTERS, STRICT_MATCH_FILTERS } from '../config/default-config';
import { search } from './search';
import { setMusicSearchConfig } from './setMusicSearchConfig';

const wanted = { id: 'wanted', artist: '宇多田ヒカル', title: '桜流し' };

const useRules = (matchFilters: string[]) => setMusicSearchConfig({
    matchFilters,
    textProcessing: { filterOutWords: [], filterOutQuotes: [], cutOffSeparators: [] },
    searchApproaches: [],
    options: { enableCaching: false, maxCacheSize: 0, debugMode: false }
});

beforeEach(() => useRules(DEFAULT_MATCH_FILTERS));

it('finds a song with a Japanese name, and no other song', () => {
    const found = search(wanted, [
        { id: 'other artist', artist: '米津玄師', title: '感電' },
        { id: 'other song', artist: '宇多田ヒカル', title: '花束を君に' },
        { id: 'the song', artist: '宇多田ヒカル', title: '桜流し' }
    ]);

    expect(found.map(({ id }) => id)).toEqual(['the song']);
});

describe('with the strict rules', () => {
    const find = { id: 'wanted', artist: 'Nena', title: 'Leuchtturm', duration_ms: 200_000 };
    const same = { id: 'same', artist: 'Nena', title: 'Leuchtturm', duration_ms: 201_000 };
    const long = { ...same, id: 'long', duration_ms: 420_000 };
    const noLength = { ...same, id: 'no length', duration_ms: undefined };
    const remix = { ...same, id: 'remix', title: 'Leuchtturm (Jauz remix)' };
    const otherSong = { ...same, id: 'other song', title: 'Rette mich' };
    const longerName = { ...same, id: 'longer name', title: 'Leuchtturm II' };
    const otherArtist = { ...same, id: 'other artist', artist: 'Falco' };
    const ids = (song: typeof find | Omit<typeof find, 'duration_ms'>) => search(song, [long, noLength, remix, otherSong, same]).map(({ id }) => id);

    beforeEach(() => useRules(STRICT_MATCH_FILTERS));

    it('takes only the version with the wanted length', () => {
        expect(ids(find)).toEqual(['same']);
    });

    it('finds a song that came without a length, but no other version of it', () => {
        const { duration_ms: _, ...unknown } = find;

        expect(ids(unknown)).toHaveLength(3);
        expect(ids(unknown)).toEqual(expect.arrayContaining(['long', 'no length', 'same']));
        expect(search(unknown, [remix, otherSong, longerName])).toEqual([]);
        expect(ids({ ...find, duration_ms: 0 })).toEqual(ids(unknown));
    });

    it.each([
        ['artist:match AND duration:similarity>=0.65'],
        ['duration:similarity>=0.65'],
        ['artist:match AND title:contains AND duration:similarity>=0.65'],
        ['artist:match AND title:similarity>=0.8 AND duration:similarity>=0.65'],
        ['title:match AND duration:similarity>=0.65'],
        ['artist:not AND title:match AND duration:similarity>=0.65'],
        ['title:match OR duration:similarity>=0.65 AND artist:match']
    ])('keeps the length check of "%s", which would let another song through without it', rule => {
        const { duration_ms: _, ...unknown } = find;
        useRules([rule]);

        expect(search(unknown, [otherSong, longerName, otherArtist])).toEqual([]);
    });
});
