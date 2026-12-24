import { expect, it } from 'vitest';
import { DEFAULT_TEXT_PROCESSING } from '../config/default-config';
import { validateTextProcessing } from './validateTextProcessing';

it('accepts the defaults', () => {
    expect(validateTextProcessing(DEFAULT_TEXT_PROCESSING)).toBe(true);
});

// A number in a list would make every search throw
it.each([undefined, null, [], {}, { ...DEFAULT_TEXT_PROCESSING, filterOutWords: ['remix', 5] }, { ...DEFAULT_TEXT_PROCESSING, cutOffSeparators: '-' }])('refuses %j', config => {
    expect(validateTextProcessing(config)).toBe(false);
});
