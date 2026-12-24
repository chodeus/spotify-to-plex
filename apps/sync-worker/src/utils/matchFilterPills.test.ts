import { DEFAULT_MATCH_FILTERS } from '@spotify-to-plex/music-search/config/default-config';
import { matchFiltersProblem } from '@spotify-to-plex/music-search/validation/matchFiltersProblem';
import { describe, expect, it } from 'vitest';
import { pillText } from '../../../web/src/helpers/matchFilterNames';
import { expressionToPills } from '../../../web/src/utils/expressionToPills';
import { pillsToExpression } from '../../../web/src/utils/pillsToExpression';

const words = (rule: string) => expressionToPills(rule)?.map((pill, index) => `${index > 0 ? `${pill.combinator} ` : ''}${pillText(pill)}`)
    .join(' ');

describe('the comparisons of a rule', () => {
    it.each([
        ...DEFAULT_MATCH_FILTERS,
        'artist:contains OR title:match AND duration:similarity>=0.65 AND version:match',
        'title:similarity>=1',
        'title:similarity>=0'
    ])('give %s back as it was', rule => {
        expect(matchFiltersProblem([rule])).toBeUndefined();
        expect(pillsToExpression(expressionToPills(rule) ?? [])).toBe(rule);
    });

    it.each([
        ['artist:match AND title:similarity>=0.8', 'Artist matches AND Title 80% similar'],
        ['artistWithTitle:similarity>=0.855 OR album:contains', 'Artist with title 85.5% similar OR Album contains'],
        ['artist:match AND title', 'Artist matches AND Title: choose how'],
        ['', '']
    ])('read %j as %j', (rule, text) => {
        expect(words(rule)).toBe(text);
    });

    // Shown as text instead, so that a change to the rule cannot drop a part of it
    it.each(['artist:is', 'artist:match>=0.5', 'title:similarity', 'genre:match', 'artist:match title:match'])('are not known for %s', rule => {
        expect(expressionToPills(rule)).toBeUndefined();
    });
});
