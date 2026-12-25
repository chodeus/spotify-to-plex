import { describe, expect, it } from 'vitest';
import { numbersDiffer, titleNumbers } from './titleNumbers';

describe('titleNumbers', () => {
    it.each([
        ['Greatest Hits 2', '2'],
        ['Greatest Hits II', '2'],
        ['Volume Two', '2'],
        ['サウンドトラック２', '2'],
        ['Album Ⅱ', '2'],
        ['第二集', '2'],
        ['第02集', '2'],
        ['Том второй', '2'],
        ['Песня №2', '2'],
        ['10,000 Days', '10000'],
        ['第十集', '10'],
        ['第十二集', '12'],
        ['第二十一集', '21'],
        ['一九八四', '一九八四'],
        ['サウンドトラック 下巻', '下'],
        ['베스트 하', '하']
    ])('reads %s', (title, number) => {
        expect(titleNumbers(title)).toEqual([number]);
    });

    // Letters inside a word are no number, and neither is "above" in a title
    it.each(['Félix', '上を向いて歩こう', '하늘', 'Mix'])('finds none in %s', title => {
        expect(titleNumbers(title)).toEqual([]);
    });
});

describe('numbersDiffer', () => {
    it.each([
        ['Movement 1', 'Movement 2'],
        ['第1楽章', '第2楽章'],
        ['第十集', '第十一集'],
        ['Часть первая', 'Часть вторая'],
        ['Symphony No. 5: I', 'Symphony No. 5: II'],
        ['Symphony No. 1: I', 'Symphony No. 1: II']
    ])('tells %s from %s', (a, b) => {
        expect(numbersDiffer(a, b)).toBe(true);
    });

    // A tag may leave a number out, put the track number first, or name another master
    it.each([
        ['Another Song', 'Another Song, Pt. 2'],
        ['Song 2', '03 Song 2'],
        ['Song 2', '02 Song 2'],
        ['第十二集', '第12集'],
        ['Song (2009 Remaster)', 'Song (2015 Remaster)'],
        ['Movement 1', 'Movement I'],
        ['Vì Em', 'Vi Em']
    ])('does not tell %s from %s', (a, b) => {
        expect(numbersDiffer(a, b)).toBe(false);
    });
});
