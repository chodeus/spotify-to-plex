import { describe, expect, it } from 'vitest';
import { isOtherRecording } from './isOtherRecording';

describe('isOtherRecording', () => {
    it.each([
        ['Cola (Robin Schulz remix)', 'Cola'],
        ['Yosemite (instrumental mix)', 'Yosemite'],
        ['Cola - Robin Schulz Remix', 'Cola'],
        ['Dream Bigger (Extended Mix)', 'Dream Bigger'],
        // A kept year bracket counts as another recording
        ['Fame (2009)', 'Fame']
    ])('"%s" in the group "%s" is another recording', (release, group) => {
        expect(isOtherRecording(release, group)).toBe(true);
    });

    it.each([
        ['Cola', 'Cola'],
        ['COLA', 'Cola'],
        ['Hooked (Deluxe Edition)', 'Hooked'],
        ['In Utero - 20th Anniversary Remaster', 'In Utero'],
        ['Words (feat. Zara Larsson)', 'Words'],
        ['Back to Black', 'Back to Black (Deluxe Edition)']
    ])('"%s" in the group "%s" is the same recording', (release, group) => {
        expect(isOtherRecording(release, group)).toBe(false);
    });
});
