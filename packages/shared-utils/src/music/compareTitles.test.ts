import { describe, expect, it } from 'vitest';
import { compareTitles } from './compareTitles';

const same = (a: string, b: string) => compareTitles(a, b, true);

describe('compareTitles', () => {
    it.each([
        ['桜流し', '感電'],
        ['宇多田ヒカル', '米津玄師'],
        ['感電 (Live)', '桜流し (Live)'],
        ['Группа крови', 'Звезда по имени Солнце'],
        ['Lạ', 'Lỡ'],
        ['桜流し', '!!!'],
        ['桜流し', 'Sakura Nagashi'],
        ['=', '+'],
        ['!!!', '!!!!'],
        ['?????', '??????'],
        ['MØ', 'M'],
        ['ハート', 'バード'],
        ['バス', 'パス'],
        ['ガキ', 'カギ'],
        ['4', '第4集'],
        ['ขาว', 'ข้าว'],
        ['Symphony: Movement 1', 'Symphony: Movement 2'],
        ['Paper Lanterns 1', 'Paper Lanterns 10'],
        ['Symphony No. 1: I', 'Symphony No. 1: II'],
        ['Collection (第一集)', 'Collection (第二集)'],
        ['交響曲第5番 ハ短調 第1楽章', '交響曲第5番 ハ短調 第2楽章'],
        ['Симфония № 5, часть 1', 'Симфония № 5, часть 2']
    ])('tells %s from %s', (a, b) => {
        const { match, contains, similarity } = same(a, b);
        expect({ match, contains, close: similarity >= 0.8 }).toEqual({ match: false, contains: false, close: false });
    });

    it.each([
        ['桜流し', '桜流し'],
        ['Группа Крови', 'группа крови'],
        ['Beyoncé', 'Beyonce'],
        ['Beyonce\u0301', 'Beyoncé'],
        ['Dvořák', 'Dvorak'],
        ['MØ', 'mø'],
        ['Æther', 'Aether'],
        ['AC/DC', 'ACDC'],
        ['Hawai\u02BBi', 'Hawai\'i'],
        ['+', '+'],
        ['7', '7'],
        ['Чёрный', 'Черный'],
        ['피 땀 눈물', '피땀눈물'],
        ['アイドル (Idol)', 'アイドル（Idol）'],
        ['Idol - アイドル', 'Idol アイドル'],
        ['24/7', '247'],
        ['Cola - Robin Schulz Remix', 'Cola (Robin Schulz remix)'],
        ['Cola – Live', 'Cola [Live]'],
        ['ทะเล', 'ทะเล']
    ])('finds %s in %s', (a, b) => {
        expect(same(a, b)).toMatchObject({ match: true, similarity: 1 });
    });

    it('still finds a near name that has the same numbers, or leaves one out', () => {
        expect(same('Symphony No. 5: II. Andante', 'Symphony Nr. 5: 2. Andante').similarity).toBeGreaterThanOrEqual(0.8);
        expect(same('Another Paper Lantern', 'Another Paper Lantern, Pt. 2').contains).toBe(true);
        expect(same('Paper Lanterns (2009 Remaster)', 'Paper Lanterns (2015 Remaster)').similarity).toBeGreaterThanOrEqual(0.8);
    });

    it('finds a short name with a sign in a longer title, and not in other words', () => {
        expect(same('Me & U (Radio Edit)', 'Me & U').contains).toBe(true);
        expect(same('Show Me Up', 'Me & U').contains).toBe(false);
        expect(same('Show Me Up', 'Me - U').contains).toBe(false);
    });

    // A tag often holds the name in two scripts
    it.each([
        ['BTS (방탄소년단)', 'BTS'],
        ['방탄소년단 (BTS)', 'BTS'],
        ['First Love (初恋)', 'First Love'],
        ['BTS (방탄소년단)', 'BTS (防弾少年団)'],
        ['BTS (방탄소년단)', '防弾少年団 (BTS)'],
        ['X (엑스)', 'X'],
        ['Yo Hitoto (一青窈)', '一青窈 (Yo Hitoto)']
    ])('finds %s by its Latin name', (a, b) => {
        expect(same(a, b).match).toBe(true);
    });
});
