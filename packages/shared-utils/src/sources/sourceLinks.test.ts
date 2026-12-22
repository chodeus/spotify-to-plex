import { describe, expect, it } from 'vitest';
import { listenBrainzPlaylistId, sourceOf, sourceOfLoaded, trackLink } from './sourceLinks';

const SPOTIFY_ID = '4uLU6hMCjMI75M1A2tKUQC';
const MBID = '863dd3b3-c525-427c-a0fb-faa75b1dde37';

describe('listenBrainzPlaylistId', () => {
    it("gives the id in a ListenBrainz playlist's uri, and none for another uri", () => {
        expect(listenBrainzPlaylistId(`listenbrainz:playlist:${MBID}`)).toBe(MBID);
        expect(listenBrainzPlaylistId(`spotify:playlist:${SPOTIFY_ID}`)).toBeUndefined();
    });
});

describe('sourceOf', () => {
    it("names a saved item's source by its uri", () => {
        expect(sourceOf(`spotify:playlist:${SPOTIFY_ID}`)).toBe('spotify');
        expect(sourceOf('spotify:liked:someone')).toBe('spotify');
        expect(sourceOf(`listenbrainz:playlist:${MBID}`)).toBe('listenbrainz');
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

    it('gives no link for a local file, nor for an id of the other source', () => {
        expect(trackLink('spotify', 'spotify:local:Artist:Album:Song:200')).toBeUndefined();
        expect(trackLink('spotify', MBID)).toBeUndefined();
        expect(trackLink('listenbrainz', SPOTIFY_ID)).toBeUndefined();
    });
});
