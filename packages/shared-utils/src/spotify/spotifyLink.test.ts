import { describe, expect, it } from 'vitest';
import { spotifyLinkParts, spotifyLinks, spotifyTrackIdInText } from './spotifyLink';

const ID = '37i9dQZF1DXcBWIGoYBM5M';
const OTHER_ID = '4uLU6hMCjMI75M1A2tKUQC';

describe('spotifyLinkParts', () => {
    it('reads the kind and id of a playlist, album or track link', () => {
        expect(spotifyLinkParts(`https://open.spotify.com/playlist/${ID}`)).toEqual({ kind: 'playlist', id: ID });
        expect(spotifyLinkParts(`https://open.spotify.com/album/${ID}`)).toEqual({ kind: 'album', id: ID });
        expect(spotifyLinkParts(`https://open.spotify.com/track/${ID}`)).toEqual({ kind: 'track', id: ID });
    });

    // The address bar gives /intl-de/, the share button adds ?si=
    it('reads a link with a locale before the kind, a share suffix or a closing slash', () => {
        expect(spotifyLinkParts(`https://open.spotify.com/intl-de/playlist/${ID}`)).toEqual({ kind: 'playlist', id: ID });
        expect(spotifyLinkParts(`https://open.spotify.com/intl-pt/track/${ID}?si=abc123`)).toEqual({ kind: 'track', id: ID });
        expect(spotifyLinkParts(` https://open.spotify.com/playlist/${ID}/?si=abc123&nd=1 `)).toEqual({ kind: 'playlist', id: ID });
    });

    it('reads an older link that names the owner first, and a link pasted without its scheme', () => {
        expect(spotifyLinkParts(`https://open.spotify.com/user/someone/playlist/${ID}`)).toEqual({ kind: 'playlist', id: ID });
        expect(spotifyLinkParts(`open.spotify.com/track/${ID}`)).toEqual({ kind: 'track', id: ID });
    });

    it('reads a uri', () => {
        expect(spotifyLinkParts(`spotify:playlist:${ID}`)).toEqual({ kind: 'playlist', id: ID });
        expect(spotifyLinkParts(`spotify:track:${ID}`)).toEqual({ kind: 'track', id: ID });
    });

    // The Test Configuration field can open holding the last id, and a paste can then land beside it
    it('reads a link or uri that sits inside other text', () => {
        expect(spotifyLinkParts(`${OTHER_ID}https://open.spotify.com/track/${ID}?si=abc123`)).toEqual({ kind: 'track', id: ID });
        expect(spotifyLinkParts(`${OTHER_ID}spotify:track:${ID}`)).toEqual({ kind: 'track', id: ID });
        expect(spotifyLinkParts(`Listen: https://open.spotify.com/intl-de/playlist/${ID} tonight`)).toEqual({ kind: 'playlist', id: ID });
        expect(spotifyLinkParts(`see open.spotify.com/track/${ID} tonight`)).toEqual({ kind: 'track', id: ID });
    });

    // A link copied out of a sentence or a Markdown link brings what follows it
    it('reads a link or uri with punctuation after its id', () => {
        expect(spotifyLinkParts(`Listen: https://open.spotify.com/track/${ID}.`)).toEqual({ kind: 'track', id: ID });
        expect(spotifyLinkParts(`[tonight](https://open.spotify.com/playlist/${ID})`)).toEqual({ kind: 'playlist', id: ID });
        expect(spotifyLinkParts(`"spotify:album:${ID}",`)).toEqual({ kind: 'album', id: ID });
        expect(spotifyLinkParts(`(https://open.spotify.com/album/${ID}/).`)).toEqual({ kind: 'album', id: ID });
    });

    // An archive's address holds the whole link it saved
    it('reads a whole Spotify link that sits inside another link', () => {
        expect(spotifyLinkParts(`https://web.archive.org/web/2024/https://open.spotify.com/playlist/${ID}`)).toEqual({ kind: 'playlist', id: ID });
    });

    // An album link can carry the song it was opened for, as ?highlight=spotify:track:<id>
    it('reads an album link that highlights a track as the album', () => {
        expect(spotifyLinkParts(`https://open.spotify.com/album/${ID}?highlight=spotify:track:${OTHER_ID}`)).toEqual({ kind: 'album', id: ID });
    });

    it("gives nothing for another site's link: a Spotify-shaped path, a host that resembles Spotify's, or a path that holds Spotify's host with no scheme", () => {
        expect(spotifyLinkParts(`https://listenbrainz.org/playlist/${ID}`)).toBeUndefined();
        expect(spotifyLinkParts(`https://notspotify.com/playlist/${ID}`)).toBeUndefined();
        expect(spotifyLinkParts(`https://open.spotify.com.example.org/playlist/${ID}`)).toBeUndefined();
        expect(spotifyLinkParts(`https://example.org/open.spotify.com/playlist/${ID}`)).toBeUndefined();
        expect(spotifyLinkParts(`example.org/open.spotify.com/playlist/${ID}`)).toBeUndefined();
    });

    it('gives nothing for a link with no id or a bad id, a uri that names the owner first, or plain text', () => {
        expect(spotifyLinkParts('https://open.spotify.com/playlist')).toBeUndefined();
        expect(spotifyLinkParts('https://open.spotify.com/intl-de')).toBeUndefined();
        expect(spotifyLinkParts('https://open.spotify.com/playlist/not%2Fan-id')).toBeUndefined();
        expect(spotifyLinkParts(`spotify:user:someone:playlist:${ID}`)).toBeUndefined();
        expect(spotifyLinkParts(ID)).toBeUndefined();
        expect(spotifyLinkParts('')).toBeUndefined();
    });
});

describe('spotifyTrackIdInText', () => {
    it('reads the track of a link or uri, wherever it sits in the text', () => {
        expect(spotifyTrackIdInText(`https://open.spotify.com/intl-de/track/${ID}?si=abc123`)).toBe(ID);
        expect(spotifyTrackIdInText(`spotify:track:${ID}`)).toBe(ID);
        expect(spotifyTrackIdInText(`${OTHER_ID}https://open.spotify.com/track/${ID}`)).toBe(ID);
        expect(spotifyTrackIdInText(`${OTHER_ID}spotify:track:${ID}`)).toBe(ID);
        expect(spotifyTrackIdInText(`Listen: https://open.spotify.com/track/${ID}.`)).toBe(ID);
    });

    it('reads the track an album link highlights', () => {
        expect(spotifyTrackIdInText(`https://open.spotify.com/album/${OTHER_ID}?highlight=spotify:track:${ID}`)).toBe(ID);
    });

    it('gives nothing for a playlist link, a bare id or no text', () => {
        expect(spotifyTrackIdInText(`https://open.spotify.com/playlist/${ID}`)).toBeUndefined();
        expect(spotifyTrackIdInText(ID)).toBeUndefined();
        expect(spotifyTrackIdInText('')).toBeUndefined();
    });
});

describe('spotifyLinks', () => {
    it('links every Spotify id, as a track or an album', () => {
        expect(spotifyLinks('track', [ID, OTHER_ID])).toEqual([`https://open.spotify.com/track/${ID}`, `https://open.spotify.com/track/${OTHER_ID}`]);
        expect(spotifyLinks('album', [ID])).toEqual([`https://open.spotify.com/album/${ID}`]);
    });

    // A MusicBrainz id, a local file's uri and an empty id are no Spotify ids
    it('gives no link for an id that is not a Spotify id', () => {
        expect(spotifyLinks('track', ['e97f805a-ab48-4c52-855e-07049142113d', ID, 'spotify:local:Artist:Album:Song:200', null, ''])).toEqual([`https://open.spotify.com/track/${ID}`]);
    });
});
