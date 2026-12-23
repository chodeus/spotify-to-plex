import { describe, expect, it } from 'vitest';
import { appleMusicPlaylistRef, isAppleMusicLink, listenBrainzPlaylistId, sourceOf, sourceOfLoaded, toSourceUri, trackLink } from './sourceLinks';

const SPOTIFY_ID = '4uLU6hMCjMI75M1A2tKUQC';
const MBID = '863dd3b3-c525-427c-a0fb-faa75b1dde37';
const APPLE_SONG = '6822497774';
const APPLE_PLAYLIST = 'pl.u-AbCd3fGh1Jk';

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
        'https://music.apple.com/us/album/sempiternal/1440935467',
        'https://music.apple.com/us/song/housewife/6822497774',
        `https://music.apple.com/playlist/${APPLE_PLAYLIST}`,
        `https://music.apple.com/usa/playlist/${APPLE_PLAYLIST}`,
        'https://music.apple.com/library/playlist/p.AbCd3fGh1JkLmN',
        'https://music.apple.com/us/playlist/todays-hits',
        `https://music.apple.com/us/playlist/dinner-mix/${APPLE_PLAYLIST}_x`,
        `https://notmusic.apple.com/us/playlist/${APPLE_PLAYLIST}`,
        `https://music.apple.com.example.com/us/playlist/${APPLE_PLAYLIST}`,
        `https://example.com/music.apple.com/us/playlist/${APPLE_PLAYLIST}`,
        'road mix',
        ''
    ])('reads nothing from %j', text => {
        expect(toSourceUri(text)).toBeUndefined();
    });

    it.each([
        ['https://music.apple.com/us/playlist/todays-hits/pl.f4d106fed2bd41149aaacabb233eb5eb', 'us:pl.f4d106fed2bd41149aaacabb233eb5eb'],
        [`https://music.apple.com/de/playlist/${APPLE_PLAYLIST}`, `de:${APPLE_PLAYLIST}`],
        [`https://music.apple.com/us/playlist/dinner-mix/${APPLE_PLAYLIST}/?l=en-GB`, `us:${APPLE_PLAYLIST}`],
        [`music.apple.com/jp/playlist/ディナー・ミックス/${APPLE_PLAYLIST}#top`, `jp:${APPLE_PLAYLIST}`],
        [`https://embed.music.apple.com/us/playlist/dinner-mix/${APPLE_PLAYLIST}`, `us:${APPLE_PLAYLIST}`],
        [`HTTPS://MUSIC.APPLE.COM/US/playlist/dinner-mix/${APPLE_PLAYLIST}`, `us:${APPLE_PLAYLIST}`],
        [`My dinner mix: https://music.apple.com/us/playlist/dinner-mix/${APPLE_PLAYLIST}.`, `us:${APPLE_PLAYLIST}`]
    ])("reads an Apple Music playlist's page into its uri, with the storefront in lower case and the id as typed: %s", (link, parts) => {
        expect(toSourceUri(link)).toBe(`applemusic:playlist:${parts}`);
    });

    it('reads a Spotify link or uri as before, whatever its kind', () => {
        expect(toSourceUri(`https://open.spotify.com/playlist/${SPOTIFY_ID}?si=abc`)).toBe(`spotify:playlist:${SPOTIFY_ID}`);
        expect(toSourceUri(` spotify:album:${SPOTIFY_ID} `)).toBe(`spotify:album:${SPOTIFY_ID}`);
        expect(toSourceUri(`https://open.spotify.com/intl-de/track/${SPOTIFY_ID}`)).toBe(`spotify:track:${SPOTIFY_ID}`);
    });

    it("reads the ListenBrainz playlist's page from a text that also holds a Spotify link", () => {
        expect(toSourceUri(`https://open.spotify.com/playlist/${SPOTIFY_ID} https://listenbrainz.org/playlist/${MBID}`)).toBe(uri);
    });

    it("reads the Apple Music playlist's page from a text that also holds a Spotify link, and the ListenBrainz one's from a text that holds all three", () => {
        const both = `https://open.spotify.com/playlist/${SPOTIFY_ID} https://music.apple.com/us/playlist/${APPLE_PLAYLIST}`;

        expect(toSourceUri(both)).toBe(`applemusic:playlist:us:${APPLE_PLAYLIST}`);
        expect(toSourceUri(`${both} https://listenbrainz.org/playlist/${MBID}`)).toBe(uri);
    });
});

describe('isAppleMusicLink', () => {
    it.each([
        'https://music.apple.com/us/album/sempiternal/1440935467',
        `https://music.apple.com/playlist/${APPLE_PLAYLIST}`,
        'https://embed.music.apple.com/us/album/1440935467',
        'my mix is on MUSIC.APPLE.COM'
    ])('finds an address on Apple Music in %j', text => {
        expect(isAppleMusicLink(text)).toBe(true);
    });

    it.each([
        'https://notmusic.apple.com/us/album/1440935467',
        'https://music.apple.com.example.com/us/album/1440935467',
        'https://example.com/music.apple.com/us/album/1440935467',
        'https://www.apple.com/apple-music/',
        `https://open.spotify.com/playlist/${SPOTIFY_ID}`,
        ''
    ])('finds none in %j', text => {
        expect(isAppleMusicLink(text)).toBe(false);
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
