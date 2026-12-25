import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { linkSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

vi.mock('./findMissingTidalTracks', () => ({ findMissingTidalTracks: async (tracks: { id: string }[]) => tracks.map(track => ({ id: track.id, tidal_id: `tidal-${track.id}` })) }));
vi.mock('./findMissingTidalAlbums', () => ({ findMissingTidalAlbums: async () => ['tidal-album'] }));

const { mergeMissingLists, missingAlbumListsFor, missingListsFor, underLastAlbum, writeMissingLists } = await import('./missingLists');

const [SPOTIFY_ID, OTHER_SPOTIFY_ID] = ['4uLU6hMCjMI75M1A2tKUQC', '7BXKgh6qHpnNCx3Vkxj8jN'];
const [RECORDING_MBID, RELEASE_MBID] = ['e97f805a-ab48-4c52-855e-07049142113d', '386221ed-e25e-41cc-9e22-b9f7cac1626c'];
const [APPLE_SONG, APPLE_ALBUM] = ['6822497774', '1440935467'];
const track = (id: string, extra: object = {}) => ({ id, title: 'Song', album: 'Album', album_id: 'al1', artists: ['Artist'], ...extra });
const lists = (extra: object = {}) => ({ spotify: [], tidal: [], lidarr: [], slskd: [], ...extra });
const album = (name: string, id = 'al1') => ({ artist_name: 'Artist', album_name: name, spotify_album_id: id });
const slskd = (id: string, name = 'Song', albumId = 'al1') => ({ spotify_id: id, artist_name: 'Artist', track_name: name, album_name: 'Album', spotify_album_id: albumId });

describe('missingListsFor', () => {
    it('lists a missing track for each destination, by its bare spotify id', async () => {
        expect(await missingListsFor([track('spotify:track:a')])).toEqual({
            spotify: ['a'],
            tidal: ['tidal-spotify:track:a'],
            lidarr: [album('Album')],
            slskd: [slskd('a')]
        });
    });

    // Playlist and scraped track artists come split on commas; the album artist does not
    it('names the album by its album artist for Lidarr, whole, and the track by its first artist for slskd', async () => {
        const result = await missingListsFor([track('a', { artists: ['Above', 'Below'], album_artist: 'Above, Below' }), track('b', { album_artist: '  ' })]);

        expect(result.lidarr).toEqual([{ ...album('Album'), artist_name: 'Above, Below' }, album('Album')]);
        expect(result.slskd[0]).toMatchObject({ artist_name: 'Above' });
    });

    // The slskd job checks a file's length against it, where the match filters ask for that
    it('keeps the track length for slskd', async () => {
        const result = await missingListsFor([track('a', { duration_ms: 200_000 })]);

        expect(result.slskd[0]).toMatchObject({ duration_ms: 200_000 });
    });

    it('sends a local file to Lidarr only, and a track with no known album to the track lists only', async () => {
        vi.spyOn(console, 'log').mockImplementation(() => { /* expected */ });

        const result = await missingListsFor([track('spotify:local:Artist:Album:Song:200'), track('b', { album_id: 'unknown' })]);

        expect(result.spotify).toEqual(['b']);
        expect(result.lidarr).toEqual([album('Album')]);
        expect(result.slskd).toEqual([slskd('b', 'Song', 'unknown')]);
    });
});

describe('underLastAlbum', () => {
    const limited = track(`spotify:track:${SPOTIFY_ID}`, { album: 'Scraped', album_id: 'unknown' });
    const lastWith = (albumId?: string) => [
        lists({ slskd: [slskd(OTHER_SPOTIFY_ID, 'Song', OTHER_SPOTIFY_ID)], lidarr: [album('Other', OTHER_SPOTIFY_ID)] }),
        lists({ slskd: [slskd(SPOTIFY_ID, 'Song', 'unknown')] }),
        lists({ slskd: [{ ...slskd(SPOTIFY_ID), spotify_album_id: albumId }], lidarr: albumId ? [{ ...album('Listed', albumId), artist_name: 'Band' }] : [] })
    ];

    it('puts a track with no known album under the album of its last listing in any playlist', () => {
        const albumId = '6s84u2TUpR3wdUv4NgKA2j';

        expect(underLastAlbum(limited, lastWith(albumId))).toEqual({ ...limited, album: 'Listed', album_id: albumId, album_artist: 'Band' });
    });

    it('leaves a track whose album is known as it is, whatever its last listing says', () => {
        const known = track(SPOTIFY_ID, { album_id: OTHER_SPOTIFY_ID });

        expect(underLastAlbum(known, lastWith('6s84u2TUpR3wdUv4NgKA2j'))).toBe(known);
    });

    // Apple Music and ListenBrainz give "unknown" for a song they name no album for, so an earlier one does not come back
    it.each([['no album id', undefined], ['"unknown"', 'unknown'], ['an Apple Music album', APPLE_ALBUM], ['a MusicBrainz release', RELEASE_MBID]])('leaves a track last listed with %s as it is', (_label, albumId) => {
        expect(underLastAlbum(limited, lastWith(albumId))).toBe(limited);
    });
});

describe('missingAlbumListsFor', () => {
    it('lists the album itself, and its missing tracks for slskd under the album id', async () => {
        expect(await missingAlbumListsFor('al7', [track('spotify:track:a'), track('b', { album_id: 'al9' })])).toEqual({
            spotify: ['al7'],
            tidal: ['tidal-album'],
            lidarr: [album('Album', 'al7'), album('Album', 'al7')],
            slskd: [slskd('a', 'Song', 'al7'), slskd('b', 'Song', 'al7')]
        });
    });
});

describe('writeMissingLists', () => {
    let dir: string;
    const read = (file: string) => readFileSync(join(dir, file), 'utf8');

    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'missing-lists-'));
        process.env.STORAGE_DIR = dir;
    });

    afterEach(() => { rmSync(dir, { recursive: true, force: true }) });

    it('writes the playlists job its track files', () => {
        writeMissingLists('track', lists({ spotify: [SPOTIFY_ID, OTHER_SPOTIFY_ID], tidal: ['t1'], lidarr: [album('One')], slskd: [slskd(SPOTIFY_ID)] }));

        expect(read('missing_tracks_spotify.txt')).toBe(`https://open.spotify.com/track/${SPOTIFY_ID}\nhttps://open.spotify.com/track/${OTHER_SPOTIFY_ID}`);
        expect(read('missing_tracks_tidal.txt')).toBe('https://tidal.com/browse/track/t1');
        expect(JSON.parse(read('missing_tracks_lidarr.json'))).toEqual([album('One')]);
        expect(JSON.parse(read('missing_tracks_slskd.json'))).toEqual([slskd(SPOTIFY_ID)]);
    });

    it.each([['a ListenBrainz', RECORDING_MBID, RELEASE_MBID], ['an Apple Music', APPLE_SONG, APPLE_ALBUM]])('writes no Spotify link for %s track, whose id is not a Spotify id, and keeps it in the Lidarr and slskd lists', async (_source, id, albumId) => {
        writeMissingLists('track', await missingListsFor([track(id, { album_id: albumId }), track(SPOTIFY_ID)]));

        expect(read('missing_tracks_spotify.txt')).toBe(`https://open.spotify.com/track/${SPOTIFY_ID}`);
        expect(JSON.parse(read('missing_tracks_lidarr.json'))).toEqual([album('Album', albumId), album('Album')]);
        expect(JSON.parse(read('missing_tracks_slskd.json'))).toEqual([slskd(id, 'Song', albumId), slskd(SPOTIFY_ID)]);
    });

    it('replaces the text lists instead of writing into them, so a reader never sees half a list', () => {
        for (const file of ['missing_tracks_spotify.txt', 'missing_tracks_tidal.txt']) {
            writeFileSync(join(dir, file), 'old');
            linkSync(join(dir, file), join(dir, `${file}.old-inode`));
        }

        writeMissingLists('track', lists({ spotify: [SPOTIFY_ID], tidal: ['t1'] }));

        expect(read('missing_tracks_spotify.txt.old-inode')).toBe('old');
        expect(read('missing_tracks_tidal.txt.old-inode')).toBe('old');
    });

    it('writes the albums job its album files', () => {
        writeMissingLists('album', lists({ spotify: [SPOTIFY_ID], tidal: ['t9'], lidarr: [album('One')], slskd: [slskd('a')] }));

        expect(read('missing_albums_spotify.txt')).toBe(`https://open.spotify.com/album/${SPOTIFY_ID}`);
        expect(read('missing_albums_tidal.txt')).toBe('https://tidal.com/browse/album/t9');
        expect(JSON.parse(read('missing_albums_lidarr.json'))).toEqual([album('One')]);
        expect(JSON.parse(read('missing_albums_slskd.json'))).toEqual([slskd('a')]);
    });
});

describe('mergeMissingLists', () => {
    it('lists what two playlists both miss once, as the first listed it', () => {
        const merged = mergeMissingLists([
            lists({ spotify: ['a', 'b'], tidal: ['t1'], lidarr: [album('One')], slskd: [slskd('a')] }),
            lists({ spotify: ['b', 'c'], tidal: ['t1', 't2'], lidarr: [album('One', 'al9'), album('Two')], slskd: [slskd('a', 'Other'), slskd('c')] })
        ]);

        expect(merged).toEqual({
            spotify: ['a', 'b', 'c'],
            tidal: ['t1', 't2'],
            lidarr: [album('One'), album('Two')],
            slskd: [slskd('a'), slskd('c')]
        });
    });

    // With no album artist, as when ListenBrainz holds no release of its own for a track or the track is Apple Music's, an album is listed under each track's first artist
    it.each([['a MusicBrainz release id', RELEASE_MBID, RECORDING_MBID, '2b1d7f0e-5a3c-4e8b-9f6d-1c4a7e9b0d52'], ['an Apple Music album id', APPLE_ALBUM, APPLE_SONG, '6822497775']])('lists an album once, by its id, when its tracks come under different artists and the id is %s', async (_kind, albumId, first, second) => {
        const compilation = { album: 'Road Songs', album_id: albumId };
        const missing = await missingListsFor([track(first, { ...compilation, artists: ['First'] }), track(second, { ...compilation, artists: ['Second'] })]);

        expect(missing.lidarr.map(entry => entry.artist_name)).toEqual(['First', 'Second']);
        expect(mergeMissingLists([missing]).lidarr).toEqual([{ artist_name: 'First', album_name: 'Road Songs', spotify_album_id: albumId }]);
    });

    it.each([['before', [RELEASE_MBID, SPOTIFY_ID]], ['after', [SPOTIFY_ID, RELEASE_MBID]]])("lists an album under its Spotify id, with the release a ListenBrainz playlist lists it by, %s the Spotify one", (_order, ids) => {
        const merged = mergeMissingLists([...ids.map(id => lists({ lidarr: [album('One', id)] })), lists({ lidarr: [album('Two', OTHER_SPOTIFY_ID)] })]);

        expect(merged.lidarr).toStrictEqual([{ ...album('One', SPOTIFY_ID), musicbrainz_release_id: RELEASE_MBID }, album('Two', OTHER_SPOTIFY_ID)]);
    });

    it("lists each of two Spotify albums that share their names, and gives a ListenBrainz playlist's release to the first", () => {
        const merged = mergeMissingLists([SPOTIFY_ID, RELEASE_MBID, OTHER_SPOTIFY_ID, SPOTIFY_ID].map(id => lists({ lidarr: [album('Artist', id)] })));

        expect(merged.lidarr).toStrictEqual([{ ...album('Artist', SPOTIFY_ID), musicbrainz_release_id: RELEASE_MBID }, album('Artist', OTHER_SPOTIFY_ID)]);
    });

    it('lists an album under its Spotify id alone when an Apple Music playlist lists it first', () => {
        expect(mergeMissingLists([APPLE_ALBUM, SPOTIFY_ID].map(id => lists({ lidarr: [album('One', id)] }))).lidarr).toStrictEqual([album('One', SPOTIFY_ID)]);
    });

    it.each([
        ['before', [APPLE_ALBUM, RELEASE_MBID], { ...album('One', APPLE_ALBUM), musicbrainz_release_id: RELEASE_MBID }],
        ['after', [RELEASE_MBID, APPLE_ALBUM], album('One', RELEASE_MBID)]
    ])('lists an album once, with the release a ListenBrainz playlist lists it by, when an Apple Music playlist lists it %s that one', (_order, ids, expected) => {
        expect(mergeMissingLists(ids.map(id => lists({ lidarr: [album('One', id)] }))).lidarr).toStrictEqual([expected]);
    });

    describe('an Apple Music album that its playlist lists under two artists', () => {
        const [first, second] = ['First', 'Second'].map(artist => ({ artist_name: artist, album_name: 'Road Songs', spotify_album_id: APPLE_ALBUM }));

        it('takes the release a ListenBrainz playlist lists the album by under the second of them', () => {
            const merged = mergeMissingLists([lists({ lidarr: [first, second] }), lists({ lidarr: [{ ...second, spotify_album_id: RELEASE_MBID }] })]);

            expect(merged.lidarr).toStrictEqual([{ artist_name: 'First', album_name: 'Road Songs', spotify_album_id: APPLE_ALBUM, musicbrainz_release_id: RELEASE_MBID }]);
        });

        it('leaves the list when a Spotify playlist lists the album under the second of them', () => {
            const merged = mergeMissingLists([lists({ lidarr: [first, second] }), lists({ lidarr: [{ ...second, spotify_album_id: SPOTIFY_ID }] })]);

            expect(merged.lidarr).toStrictEqual([{ artist_name: 'Second', album_name: 'Road Songs', spotify_album_id: SPOTIFY_ID }]);
        });
    });

    it('keeps a ListenBrainz release on the list under the first of its two artists when a Spotify playlist lists the album under the second', () => {
        const [first, second] = ['First', 'Second'].map(artist => ({ artist_name: artist, album_name: 'Road Songs', spotify_album_id: RELEASE_MBID }));
        const merged = mergeMissingLists([lists({ lidarr: [first, second] }), lists({ lidarr: [{ ...second, spotify_album_id: SPOTIFY_ID }] })]);

        expect(merged.lidarr).toStrictEqual([first, { ...second, spotify_album_id: SPOTIFY_ID, musicbrainz_release_id: RELEASE_MBID }]);
    });

    it('drops a repeat within one playlist', () => {
        expect(mergeMissingLists([lists({ spotify: ['a', 'a'] })]).spotify).toEqual(['a']);
    });

    it('gives empty lists for no playlists', () => {
        expect(mergeMissingLists([])).toEqual(lists());
    });
});
