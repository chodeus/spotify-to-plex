import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_MATCH_FILTERS, STRICT_MATCH_FILTERS } from '../config/default-config';
import { search } from './search';
import { setMusicSearchConfig } from './setMusicSearchConfig';

const wanted = { id: 'wanted', artist: '宇多田ヒカル', title: '桜流し' };

const useRules = (matchFilters: string[], filterOutWords: string[] = []) => setMusicSearchConfig({
    matchFilters,
    textProcessing: { filterOutWords, filterOutQuotes: [], cutOffSeparators: [] },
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

describe('guests that only one title names', () => {
    const find = { id: 'wanted', artist: 'Swedish House Mafia', title: 'One (Your Name) (feat. Pharrell Williams) - Radio Edit', duration_ms: 163_000 };
    const radio = { id: 'radio', artist: 'Swedish House Mafia', title: 'One (Your Name) (radio edit)', duration_ms: 164_000 };

    it.each([['standard', DEFAULT_MATCH_FILTERS], ['strict', STRICT_MATCH_FILTERS]])('do not hide the song: %s', (_name, rules) => {
        useRules(rules);
        expect(search(find, [radio]).map(({ id }) => id)).toEqual(['radio']);
        expect(search({ ...radio, id: 'wanted' }, [{ ...find, id: 'guests' }]).map(({ id }) => id)).toEqual(['guests']);
    });

    it('do not hide the wanted edit behind the album cut', () => {
        useRules(DEFAULT_MATCH_FILTERS, ['radio edit']);
        const albumCut = { ...radio, id: 'album cut', title: 'One (Your Name)', duration_ms: 185_000 };
        expect(search(find, [albumCut, radio])[0]?.id).toBe('radio');
    });

    it.each([['standard', DEFAULT_MATCH_FILTERS], ['strict', STRICT_MATCH_FILTERS]])('do not hide the song without brackets either, and a remix is no guest: %s', (_name, rules) => {
        useRules(rules);
        const song = { ...radio, title: 'GDFR' };
        const credited = { ...song, id: 'credited', title: 'GDFR feat. Sage the Gemini' };
        expect(search(song, [credited])).toHaveLength(1);
        expect(search(credited, [song])).toHaveLength(1);
        expect(search(song, [{ ...song, title: 'GDFR (feat. Sage the Gemini Remix)' }])).toEqual([]);
    });

    it('do not hide it from a rule that asks for the same title', () => {
        useRules(['artist:match AND title:match']);
        expect(search({ ...find, title: 'GDFR (feat. Sage the Gemini)' }, [{ ...radio, title: 'GDFR' }])).toHaveLength(1);
        expect(search({ ...find, title: 'GDFR (feat. Sage the Gemini)' }, [{ ...radio, title: 'GDFR', duration_ms: 185_000 }])).toHaveLength(1);
        // The page that tests one song says the same
        expect(search(find, [radio, { ...radio, title: 'Greyhound' }], true).map(({ matching }) => [matching?.isMatchingApproach, matching?.title.match])).toEqual([[true, true], [false, false]]);
    });

    it.each([['standard', DEFAULT_MATCH_FILTERS], ['strict', STRICT_MATCH_FILTERS]])('still tell two recordings apart, the title written the same comes first: %s', (_name, rules) => {
        useRules(rules);
        // The other one is on the wanted album, which alone would put it first
        const alone = { id: 'alone', artist: 'Taylor Swift', title: 'Bad Blood', album: '1989', duration_ms: 200_000 };
        const together = { ...alone, id: 'together', title: 'Bad Blood (feat. Kendrick Lamar)' };

        for (const duration_ms of [200_000, undefined]) {
            expect(search({ ...alone, duration_ms }, [together, { ...alone, album: 'Hits' }])[0]?.id).toBe('alone');
            expect(search({ ...together, duration_ms }, [alone, { ...together, album: 'Hits' }])[0]?.id).toBe('together');
        }
    });

    it.each([['standard', DEFAULT_MATCH_FILTERS], ['strict', STRICT_MATCH_FILTERS]])('find no song with other guests, and no other name: %s', (_name, rules) => {
        useRules(rules);
        const wanted = { id: 'wanted', artist: 'Camila Cabello', title: 'Havana (feat. Young Thug)', duration_ms: 217_000 };
        expect(search(wanted, [{ ...wanted, id: 'remix', title: 'Havana (feat. Daddy Yankee)' }])).toEqual([]);
        expect(search({ ...wanted, title: 'Angel (feat. Shaggy)' }, [{ ...wanted, title: 'Angels' }, { ...wanted, title: 'Angel Eyes' }])).toEqual([]);
    });

    it.each([['standard', DEFAULT_MATCH_FILTERS], ['strict', STRICT_MATCH_FILTERS]])('count when the search has cut them from the title: %s', (_name, rules) => {
        useRules(rules);
        const wanted = { id: 'wanted', artist: 'The Night Owls', title: 'stay', originalTitle: 'Stay (feat. Ann)', duration_ms: 200_000 };
        const sameLength = { id: 'same length', artist: 'The Night Owls', duration_ms: 203_000 };
        expect(search(wanted, [{ ...sameLength, title: 'Stay (feat. Bob)' }])).toEqual([]);
        expect(search({ ...wanted, originalTitle: 'Stay' }, [{ ...sameLength, title: 'Stay (feat. Bob)' }])).toHaveLength(1);
    });

    it('count when Tidal keeps them apart from the title', () => {
        useRules(['artist:match AND title:match']);
        const wanted = { id: 'wanted', artist: 'The Night Owls', title: 'Stay (feat. Ann)', originalTitle: 'Stay (feat. Ann)', duration_ms: 200_000 };
        const plain = { id: 'plain', artist: 'The Night Owls', title: 'Stay', originalTitle: 'Stay', duration_ms: 200_000 };
        expect(search(wanted, [{ ...plain, originalTitle: 'Stay (feat. Bob)' }])).toEqual([]);
        expect(search(wanted, [plain])).toHaveLength(1);
    });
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
