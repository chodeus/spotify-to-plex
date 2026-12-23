import { describe, expect, it } from 'vitest';
import { appleMusicPlaylistRef, listenBrainzPlaylistId, sourceOf, sourceOfLoaded, toSourceUri, trackLink } from './sourceLinks';

const SPOTIFY_ID = '4uLU6hMCjMI75M1A2tKUQC';
const MBID = '863dd3b3-c525-427c-a0fb-faa75b1dde37';
const APPLE_SONG = '6822497774';

describe('listenBrainzPlaylistId', () => {
    it("gives the id in a ListenBrainz playlist's uri, and none for another uri", () => {
        expect(listenBrainzPlaylistId(`listenbrainz:playlist:${MBID}`)).toBe(MBID);
        expect(listenBrainzPlaylistId(`spotify:playlist:${SPOTIFY_ID}`)).toBeUndefined();
    });
});

describe('appleMusicPlaylistRef', () => {
    it("gives the storefront and the id in an Apple Music playlist's uri, and none for another uri", () => {
        expect(appleMusicPlaylistRef('applemusic:playlist:de:pl.u-AbCd3fGh1Jk')).toEqual({ storefront: 'de', id: 'pl.u-AbCd3fGh1Jk' });
        expect(appleMusicPlaylistRef(`listenbrainz:playlist:${MBID}`)).toBeUndefined();
    });

    it('gives the parts a cut or longer uri holds, which no playlist has', () => {
        expect(appleMusicPlaylistRef('applemusic:playlist:us')).toEqual({ storefront: 'us', id: '' });
        expect(appleMusicPlaylistRef('applemusic:playlist:')).toEqual({ storefront: '', id: '' });
        expect(appleMusicPlaylistRef('applemusic:playlist:us:pl.1:2')).toEqual({ storefront: 'us', id: 'pl.1:2' });
    });
});

describe('toSourceUri', () => {
    const uri = `listenbrainz:playlist:${MBID}`;

    it.each([
        `https://listenbrainz.org/playlist/${MBID}`,
        `https://listenbrainz.org/playlist/${MBID}/`,
        `http://listenbrainz.org/playlist/${MBID}?ref=share`,
        `listenbrainz.org/playlist/${MBID}`,
        `https://beta.listenbrainz.org/playlist/${MBID.toUpperCase()}/`,
        `My weekly mix: https://listenbrainz.org/playlist/${MBID}.`,
        `my weekly mix listenbrainz.org/playlist/${MBID}`,
        `_https://listenbrainz.org/playlist/${MBID}_`
    ])("reads a ListenBrainz playlist's page into its lower-case uri: %s", link => {
        expect(toSourceUri(link)).toBe(uri);
    });

    it.each([
        'https://listenbrainz.org/user/listener/playlists/',
        `https://notlistenbrainz.org/playlist/${MBID}`,
        `https://listenbrainz.org.example.com/playlist/${MBID}`,
        `https://example.com/listenbrainz.org/playlist/${MBID}`,
        `https://listenbrainz.org/playlist/${MBID}0`,
        `https://musicbrainz.org/recording/${MBID}`,
        'https://spotify.link/AbCdEf',
        'road mix',
        ''
    ])('reads nothing from %j', text => {
        expect(toSourceUri(text)).toBeUndefined();
    });

    it('reads a Spotify link or uri as before, whatever its kind', () => {
        expect(toSourceUri(`https://open.spotify.com/playlist/${SPOTIFY_ID}?si=abc`)).toBe(`spotify:playlist:${SPOTIFY_ID}`);
        expect(toSourceUri(` spotify:album:${SPOTIFY_ID} `)).toBe(`spotify:album:${SPOTIFY_ID}`);
        expect(toSourceUri(`https://open.spotify.com/intl-de/track/${SPOTIFY_ID}`)).toBe(`spotify:track:${SPOTIFY_ID}`);
    });

    it("reads the ListenBrainz playlist's page from a text that also holds a Spotify link", () => {
        expect(toSourceUri(`https://open.spotify.com/playlist/${SPOTIFY_ID} https://listenbrainz.org/playlist/${MBID}`)).toBe(uri);
    });
});

describe('sourceOf', () => {
    it("names a saved item's source by its uri", () => {
        expect(sourceOf(`spotify:playlist:${SPOTIFY_ID}`)).toBe('spotify');
        expect(sourceOf('spotify:liked:someone')).toBe('spotify');
        expect(sourceOf(`listenbrainz:playlist:${MBID}`)).toBe('listenbrainz');
        expect(sourceOf('applemusic:playlist:us:pl.u-AbCd3fGh1Jk')).toBe('applemusic');
    });

    it('names no source for Plex media', () => {
        expect(sourceOf('/library/metadata/123')).toBeUndefined();
    });
});

describe('sourceOfLoaded', () => {
    const playlist = { type: 'spotify-playlist' as const, id: 'p', title: 'Road Mix', image: '', owner: 'listener', tracks: [] };

    it('names the source a loaded playlist carries, and Spotify for one that carries none and for an album', () => {
        expect(sourceOfLoaded({ ...playlist, source: 'listenbrainz' })).toBe('listenbrainz');
        expect(sourceOfLoaded(playlist)).toBe('spotify');
        expect(sourceOfLoaded({ type: 'spotify-album', id: 'a', title: 'Album', image: '', tracks: [] })).toBe('spotify');
    });
});

describe('trackLink', () => {
    it('leads a Spotify track to Spotify, by its bare id or its uri', () => {
        const link = { site: 'Spotify', url: `https://open.spotify.com/track/${SPOTIFY_ID}` };

        expect(trackLink('spotify', SPOTIFY_ID)).toEqual(link);
        expect(trackLink('spotify', `spotify:track:${SPOTIFY_ID}`)).toEqual(link);
    });

    it('leads a ListenBrainz track to its recording on MusicBrainz', () => {
        expect(trackLink('listenbrainz', MBID)).toEqual({ site: 'MusicBrainz', url: `https://musicbrainz.org/recording/${MBID}` });
    });

    it('leads an Apple Music track to its song page, with no storefront named', () => {
        expect(trackLink('applemusic', APPLE_SONG)).toEqual({ site: 'Apple Music', url: `https://music.apple.com/song/${APPLE_SONG}` });
    });

    it('gives no link for a local file, nor for an id of another source', () => {
        expect(trackLink('spotify', 'spotify:local:Artist:Album:Song:200')).toBeUndefined();
        expect(trackLink('spotify', MBID)).toBeUndefined();
        expect(trackLink('spotify', APPLE_SONG)).toBeUndefined();
        expect(trackLink('listenbrainz', SPOTIFY_ID)).toBeUndefined();
        expect(trackLink('listenbrainz', APPLE_SONG)).toBeUndefined();
        expect(trackLink('applemusic', SPOTIFY_ID)).toBeUndefined();
        expect(trackLink('applemusic', MBID)).toBeUndefined();
    });
});
