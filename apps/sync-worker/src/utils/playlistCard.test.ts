import type { SavedItem } from '@spotify-to-plex/shared-types/spotify/SavedItem';
import { expect, test } from 'vitest';
import { cardOrigin, cardStatus, groupByLabel, groupNames, type LastSync, songsFound, sourceCounts, sourceStatus } from '../../../web/src/helpers/playlistCard';

const item = (id: string, rest: Partial<SavedItem> = {}): SavedItem => ({ type: 'spotify-playlist', uri: `spotify:playlist:${id}`, id, title: id, image: '', ...rest });
const NOW = new Date(2026, 11, 24, 10, 30);
const at = (year: number, month: number, day: number, hour: number, minute: number) => new Date(year, month, day, hour, minute).getTime();
const status = (last?: LastSync, rest?: Partial<SavedItem>) => cardStatus(item('a', rest ?? { sync: true }), last, NOW);

test('a card names its source and how often it is synced', () => {
    expect(cardOrigin(item('a', { sync: true, sync_interval: '2' }))).toBe('Spotify · every 2 days');
    expect(cardOrigin(item('a', { uri: 'listenbrainz:playlist:a', sync: true, sync_interval: '1' }))).toBe('ListenBrainz · every day');
    expect(cardOrigin(item('a', { uri: 'applemusic:playlist:us:pl.a', sync: false, sync_interval: '2' }))).toBe('Apple Music');
    expect(cardOrigin(item('a', { type: 'spotify-album', uri: 'spotify:album:a', sync: true, sync_interval: '7' }))).toBe('Spotify album · every 7 days');
    expect(cardOrigin(item('a', { type: 'plex-media', uri: '/library/metadata/1', sync: true }))).toBe('Plex');
});

test('an interval of 0, or none, is said as every day: the nightly run syncs it each time', () => {
    expect(cardOrigin(item('a', { sync: true, sync_interval: '0' }))).toBe('Spotify · every day');
    expect(cardOrigin(item('a', { sync: true }))).toBe('Spotify · every day');
});

test('a synced card says when, in the words of the day', () => {
    expect(status({ synced_at: at(2026, 11, 24, 3, 2) })).toEqual({ kind: 'ok', text: 'Synced today, 03:02' });
    expect(status({ synced_at: at(2026, 11, 23, 23, 59) }).text).toBe('Synced yesterday, 23:59');
    expect(status({ synced_at: at(2026, 11, 21, 3, 2) }).text).toBe('Synced 21 Dec, 03:02');
    expect(status({ synced_at: at(2025, 11, 31, 3, 2) }).text).toBe('Synced 31 Dec 2025, 03:02');
});

test('yesterday is found across the start of a month', () => {
    expect(cardStatus(item('a', { sync: true }), { synced_at: at(2026, 10, 30, 3, 2) }, new Date(2026, 11, 1, 9)).text).toBe('Synced yesterday, 03:02');
});

test('a failed sync comes before what synced earlier, with the reason and the last good sync', () => {
    expect(status({ error: 'Plex did not answer', synced_at: at(2026, 11, 22, 3, 2), first_tracks: 300 })).toEqual({ kind: 'error', text: 'Last sync failed', detail: 'Plex did not answer (Synced 22 Dec, 03:02)' });
    expect(status({ error: 'Plex did not answer' }).detail).toBe('Plex did not answer');
});

test('a playlist cut short by its source says how many tracks synced', () => {
    const { kind, text } = status({ synced_at: at(2026, 11, 24, 3, 2), first_tracks: 299 });
    expect([kind, text]).toEqual(['warning', 'First 299 tracks synced']);
});

test('says how many songs the last sync found, never 100% while one is missing', () => {
    expect(songsFound({ songs: 293, found: 277 })).toBe('277 of 293 songs found (94%)');
    expect(songsFound({ songs: 1000, found: 999 })).toBe('999 of 1000 songs found (99%)');
    // 29 / 50 * 100 is 57.99… in JavaScript
    expect(songsFound({ songs: 50, found: 29 })).toBe('29 of 50 songs found (58%)');
    expect(songsFound({ songs: 12, found: 0 })).toBe('0 of 12 songs found (0%)');
    expect(songsFound({ songs: 106, found: 106 })).toBe('All 106 songs found');
    expect(songsFound({ songs: 1, found: 1 })).toBe('Its one song was found');
    // Synced by an older version, or a playlist without songs
    expect(songsFound({ first_tracks: 300 })).toBeUndefined();
    expect(songsFound({ songs: 0, found: 0 })).toBeUndefined();
});

test('a card tells the songs found of a completed sync, not beside a failure or with its sync off', () => {
    const last = { synced_at: at(2026, 11, 24, 3, 2), songs: 293, found: 277 };
    expect(status(last)).toEqual({ kind: 'ok', text: 'Synced today, 03:02', songs: '277 of 293 songs found (94%)' });
    expect(status({ ...last, first_tracks: 293 })).toMatchObject({ kind: 'warning', songs: '277 of 293 songs found (94%)' });
    expect(status({ ...last, error: 'Plex did not answer' }).songs).toBeUndefined();
    expect(status(last, { sync: false }).songs).toBeUndefined();
});

test('without a sync to tell of, the card says why', () => {
    expect(status(undefined).text).toBe('Not synced yet');
    expect(status({ error: 'gone', synced_at: 1 }, { sync: false }).text).toBe('Automatic sync is off');
    expect(status(undefined, { type: 'plex-media', sync: true }).text).toBe('For Home Assistant');
});

test('only the sources with items are counted, always in the same order', () => {
    const items = [item('a', { uri: 'applemusic:playlist:us:pl.a' }), item('b'), item('c', { type: 'spotify-album', uri: 'spotify:album:c' }), item('d', { type: 'plex-media', uri: '/library/metadata/1' })];
    expect(sourceCounts(items)).toEqual([{ source: 'spotify', count: 2 }, { source: 'applemusic', count: 1 }, { source: 'plex', count: 1 }]);
    expect(sourceCounts([])).toEqual([]);
});

test('items without a group come first, then the groups by name, each in the order given', () => {
    const items = [item('a', { label: 'Parties' }), item('b', { label: '2026' }), item('c'), item('d', { label: '' }), item('e', { label: 'Parties' })];
    expect(groupByLabel(items).map(([label, grouped]) => [label, grouped.map(({ id }) => id)])).toEqual([['Uncategorized', ['c', 'd']], ['2026', ['b']], ['Parties', ['a', 'e']]]);
});

test('a group that the user named Uncategorized is one group with the items that have none', () => {
    const items = [item('a', { label: 'Uncategorized' }), item('b', { label: '2026' }), item('c')];
    expect(groupByLabel(items).map(([label, grouped]) => [label, grouped.map(({ id }) => id)])).toEqual([['Uncategorized', ['a', 'c']], ['2026', ['b']]]);
});

test('a source says what was added from it, and when that last synced', () => {
    const album = item('c', { type: 'spotify-album', uri: 'spotify:album:c', sync: true });
    const synced = { a: { synced_at: at(2026, 11, 23, 3, 1) }, c: { synced_at: at(2026, 11, 24, 3, 2) } };
    expect(sourceStatus([item('a', { sync: true }), item('b'), album], synced, NOW)).toEqual({ kind: 'ok', text: '2 playlists and 1 album, last synced today, 03:02' });
    expect(sourceStatus([album], synced, NOW).text).toBe('1 album, last synced today, 03:02');
    expect(sourceStatus([], synced, NOW)).toEqual({ kind: 'off', text: 'Nothing added yet' });
});

test('a source with a problem says how many of its items have it, the failures first', () => {
    const items = [item('a', { sync: true }), item('b', { sync: true }), item('c', { sync: true })];
    const good = { synced_at: at(2026, 11, 24, 3, 2) };
    const cut = { ...good, first_tracks: 299 };
    const failed = { ...good, error: 'Plex did not answer' };
    expect(sourceStatus(items, { a: good, b: cut, c: good }, NOW)).toEqual({ kind: 'warning', text: '3 playlists, 1 with its first 299 tracks' });
    expect(sourceStatus(items, { a: good, b: cut, c: { ...good, first_tracks: 300 } }, NOW).text).toBe('3 playlists, 2 with only their first tracks');
    expect(sourceStatus(items, { a: failed, b: cut, c: good }, NOW)).toEqual({ kind: 'error', text: '3 playlists, 1 did not sync, 1 with its first 299 tracks' });
});

test('a source that did not sync says why, and only what was added while the last syncs are unknown', () => {
    expect(sourceStatus([item('a', { sync: true }), item('b')], {}, NOW)).toEqual({ kind: 'off', text: '2 playlists, not synced yet' });
    // Synced before its sync was turned off, or failed then: neither is news
    expect(sourceStatus([item('a'), item('b', { sync: false })], { a: { synced_at: 1 }, b: { error: 'gone' } }, NOW)).toEqual({ kind: 'off', text: '2 playlists, automatic sync is off' });
    expect(sourceStatus([item('a', { sync: true })], undefined, NOW)).toEqual({ kind: 'off', text: '1 playlist' });
});

test('the groups in use are each named once, in order', () => {
    expect(groupNames([item('a', { label: 'Rock' }), item('b'), item('c', { label: 'Jazz' }), item('d', { label: 'Rock' }), item('e', { label: '' })])).toEqual(['Jazz', 'Rock']);
});
