import { describe, expect, it } from 'vitest';
import { namesGuests, removeFeaturing, withoutGuests } from './removeFeaturing';

describe('removeFeaturing', () => {
    it('cuts a featured-artist credit', () => {
        expect(removeFeaturing('Eminem feat. Rihanna')).toBe('Eminem');
        expect(removeFeaturing('Song Featuring Someone')).toBe('Song');
        expect(removeFeaturing('Song ft. Someone')).toBe('Song');
        expect(removeFeaturing('Song (feat. Someone)')).toBe('Song');
    });

    // "feat" inside a word is not a credit
    it('leaves names that only contain "feat"', () => {
        expect(removeFeaturing('Undefeated')).toBe('Undefeated');
        expect(removeFeaturing('Feathers')).toBe('Feathers');
        expect(removeFeaturing('Defeater')).toBe('Defeater');
        expect(removeFeaturing('Little Feat')).toBe('Little Feat');
    });

    it('cuts a credit with no space after its dot, or in square brackets', () => {
        expect(removeFeaturing('Eminem feat.Rihanna')).toBe('Eminem');
        expect(removeFeaturing('Song [ft. Someone]')).toBe('Song');
    });

    // "Feat" without its dot is a word in a name, and "Ft." is a place
    it('leaves a name with "Feat" or "Ft." in the middle', () => {
        expect(removeFeaturing('Little Feat & Bonnie Raitt')).toBe('Little Feat & Bonnie Raitt');
        expect(removeFeaturing('Little Feat feat. Emmylou Harris')).toBe('Little Feat');
        expect(removeFeaturing('The Ft. Worth Symphony')).toBe('The Ft. Worth Symphony');
    });

    it('still cuts at a bracket', () => {
        expect(removeFeaturing('Song (Live)')).toBe('Song');
    });
});

describe('withoutGuests', () => {
    it('drops only the brackets that name guests', () => {
        expect(withoutGuests('One (Your Name) (feat. Pharrell Williams) - Radio Edit')).toBe('One (Your Name) - Radio Edit');
        expect(withoutGuests('Song [ft. Someone] (Live)')).toBe('Song (Live)');
        expect(withoutGuests('Song (Featuring Someone)')).toBe('Song');
        expect(withoutGuests('Song (Feather Mix) [Undefeated]')).toBe('Song (Feather Mix) [Undefeated]');
    });

    it('drops a credit without brackets, and keeps the version behind it', () => {
        expect(withoutGuests('GDFR feat. Sage the Gemini & Lookas')).toBe('GDFR');
        expect(withoutGuests('Song ft. Someone')).toBe('Song');
        expect(withoutGuests('Infinity - feat. ILIRA, iiola & Tom Cane')).toBe('Infinity');
        expect(withoutGuests('Song Featuring Someone - Live')).toBe('Song - Live');
        expect(withoutGuests('This Is What It Feels Like feat. Trevor Guthrie (W&W Extended Remix)')).toBe('This Is What It Feels Like (W&W Extended Remix)');
        expect(withoutGuests('Song ( feat. Someone) [Live]')).toBe('Song [Live]');
        expect(withoutGuests('The Ft. Worth Song')).toBe('The Ft. Worth Song');
    });

    it('keeps a credit that names a version', () => {
        for (const title of ['Low (feat. T-Pain Remix)', 'Low [Ft. Worth Mix]', 'Low feat. T-Pain Remix', 'Low ft. T-Pain Live'])
            expect(withoutGuests(title)).toBe(title);
    });
});

it('tells whether a title names guests', () => {
    expect(['Song (feat. X)', 'Song [ft. X] (Live)', 'Song feat. X', 'Song ft. X'].filter(title => !namesGuests(title))).toEqual([]);
    expect(['Song', 'Undefeated', 'Song (Feather Mix)', 'Ft. Worth', 'Low (feat. T-Pain Remix)'].filter(namesGuests)).toEqual([]);
});
