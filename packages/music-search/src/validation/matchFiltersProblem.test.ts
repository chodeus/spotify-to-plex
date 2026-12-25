import { describe, expect, it } from 'vitest';
import { DEFAULT_MATCH_FILTERS, STRICT_MATCH_FILTERS } from '../config/default-config';
import { matchFiltersProblem } from './matchFiltersProblem';

describe('matchFiltersProblem', () => {
    it.each([DEFAULT_MATCH_FILTERS, STRICT_MATCH_FILTERS])('finds none in a ready-made list', (...rules) => {
        expect(matchFiltersProblem(rules)).toBeUndefined();
    });

    it.each([
        ['title:similarity>=1', undefined],
        ['title:similarity>=1.0 OR album:match', undefined],
        ['title:similarity>=.85', undefined],
        // The parser refuses these, so the rule would match nothing
        ['title:similarity>=1.5', 'Rule 2 is not valid'],
        ['title:similarity>=85', 'Rule 2 is not valid'],
        ['title:similarity', 'Rule 2 is not valid'],
        ['artist:match AND title', 'Rule 2 does not say how to compare everything in it'],
        ['  ', 'Rule 2 is empty'],
        [null, 'Rule 2 is empty'],
        ['artist:match title:match', 'Rule 2 is not valid']
    ])('says of the second rule %j: %s', (rule, problem) => {
        expect(matchFiltersProblem(['artist:match', rule])).toBe(problem);
    });

    it.each([[[], 'There is no rule, and a sync cannot run without one'], [{}, 'The match filters are not a list of rules'], [undefined, 'The match filters are not a list of rules']])('refuses %j', (filters, problem) => {
        expect(matchFiltersProblem(filters)).toBe(problem);
    });
});
