import type { PlexTrack } from '@spotify-to-plex/plex-music-search/types/PlexTrack';
import type { Track } from '@spotify-to-plex/shared-types/spotify/Track';
import { expect, test } from 'vitest';
import type { SongMatch } from '../../../web/src/helpers/plex/withManualPick';

// The playlist page's helpers: the web app has no test runner of its own
const { plexItems, refusedTitles, searchTracks, songFor, songPicture, sortOut } = await import('../../../web/src/helpers/playlistSongs');

const track = (id: string, rest: Partial<Track> = {}): Track => ({ id, title: `Title ${id}`, artists: [`Artist ${id}`], album: `Album ${id}`, album_id: `album-${id}`, ...rest });
const song = (id: string, rest: Partial<PlexTrack> = {}): PlexTrack => ({ id, guid: `plex://track/${id}`, title: `Plex ${id}`, image: '', src: '', source: 'server://x', artist: { id: 'artist', title: `Plex artist ${id}` }, duration_ms: 200_000, ...rest });
const matched = (id: string, result: PlexTrack[], picked?: string): SongMatch => ({ id, artist: '', title: '', album: '', result, picked });
const byId = (...matches: SongMatch[]) => new Map(matches.map(match => [match.id, match]));
const ids = (tracks: Track[]) => tracks.map(({ id }) => id);

test('the song picked by hand stands for a track, else the best match', () => {
    expect(songFor(matched('a', [song('1'), song('2')]))?.id).toBe('1');
    expect(songFor(matched('a', [song('1'), song('2')], '2'))?.id).toBe('2');
    expect(songFor(matched('a', []))).toBeUndefined();
    expect(songFor()).toBeUndefined();
});

test('tracks are sorted by what is left to do: load, find, review, or nothing', () => {
    const tracks = ['none', 'missing', 'found', 'many', 'picked', 'first'].map(id => track(id));
    const left = sortOut(tracks, byId(matched('missing', []), matched('found', [song('1')]), matched('many', [song('1'), song('2')]), matched('picked', [song('1'), song('2')], '2'), matched('first', [song('1'), song('2')], '1')));

    expect([ids(left.notLoaded), ids(left.missing), ids(left.toReview)]).toEqual([['none'], ['missing'], ['many']]);
});

test('a song that is on the playlist twice is reviewed once, and missing twice', () => {
    const left = sortOut([track('a'), track('b'), track('a'), track('b')], byId(matched('a', [song('1'), song('2')]), matched('b', [])));

    expect([ids(left.toReview), ids(left.missing)]).toEqual([['a'], ['b', 'b']]);
});

test('the search looks at the names on the source and at those of every match', () => {
    const tracks = [track('a', { title: 'Take On Me', artists: ['a-ha', 'Guest'], album: 'Hunting High and Low' }), track('b')];
    const matches = byId(matched('b', [song('1'), song('2', { title: 'Second', artist: { id: 'x', title: 'Soft Cell' }, album: { id: 'y', title: 'Non-Stop', image: '' } })]));

    for (const text of ['take on', ' GUEST ', 'hunting'])
        expect(ids(searchTracks(tracks, matches, text)), text).toEqual(['a']);

    for (const text of ['second', 'soft cell', 'non-stop'])
        expect(ids(searchTracks(tracks, matches, text)), text).toEqual(['b']);

    expect(ids(searchTracks(tracks, matches, '  '))).toEqual(['a', 'b']);
    expect(searchTracks(tracks, matches, 'nothing')).toEqual([]);
});

test('a playlist goes to Plex in its own order, with the picked songs and without the missing ones', () => {
    const tracks = [track('b'), track('missing'), track('a'), track('b')];
    const { items, titles } = plexItems(tracks, byId(matched('a', [song('1'), song('2')], '2'), matched('b', [song('3')]), matched('missing', [])));

    expect(items).toEqual([{ key: '3', source: 'server://x' }, { key: '2', source: 'server://x' }, { key: '3', source: 'server://x' }]);
    expect(refusedTitles(['2', 'unknown'], titles)).toBe('Title a, unknown');
});

test('of many refused songs, the first ten are named', () => {
    const keys = Array.from({ length: 12 }, (_, index) => `k${index}`);

    expect(refusedTitles(keys.slice(0, 10), new Map())).toBe(keys.slice(0, 10).join(', '));
    expect(refusedTitles(keys, new Map())).toBe(`${keys.slice(0, 10).join(', ')} and 2 more`);
});

test("a song's picture is Plex's own, its album's without one, and never the old web address", () => {
    const album = (image: string) => ({ album: { id: 'y', title: 'Album', image } });

    expect(songPicture(song('1', { image: '/library/metadata/1/thumb/2', ...album('/library/metadata/3/thumb/4') }))).toBe('/api/plex/image?path=%2Flibrary%2Fmetadata%2F1%2Fthumb%2F2');
    expect(songPicture(song('1', { image: 'http://cps-static.rovicorp.com/x.jpg', ...album('/library/metadata/3/thumb/4') }))).toBe('/api/plex/image?path=%2Flibrary%2Fmetadata%2F3%2Fthumb%2F4');
    expect(songPicture(song('1', album('')))).toBeUndefined();
});
