// Pure: the web client imports this, so nothing here may touch node:fs
import type { GetSpotifyAlbum } from '@spotify-to-plex/shared-types/spotify/GetSpotifyAlbum';
import type { GetSpotifyPlaylist } from '@spotify-to-plex/shared-types/spotify/GetSpotifyPlaylist';
import { extractTrackId } from '../spotify/extractTrackId';
import { spotifyLinkParts, spotifyLinks } from '../spotify/spotifyLink';
import { isAppleMusicId, isMusicBrainzId } from './ids';

export type Source = 'spotify' | NonNullable<GetSpotifyPlaylist['source']>;

const LISTENBRAINZ_PLAYLIST = 'listenbrainz:playlist:';
const APPLE_MUSIC_PLAYLIST = 'applemusic:playlist:';
// A playlist's page on ListenBrainz, anywhere in the text. Its host opens the text or follows a space or a scheme; its id ends at a letter or digit
const LISTENBRAINZ_PLAYLIST_LINK = /(?:^|\s|:\/\/)(?:[\w-]+\.)*listenbrainz\.org\/playlist\/([\w-]*[\da-z])/i;
// An address on Apple Music, anywhere in the text
const APPLE_MUSIC_LINK = /(?:^|\s|:\/\/)(?:[\w-]+\.)*music\.apple\.com(?![\w.-])/i;
// A playlist's: a storefront, the playlist's name or none, then its id, read up to its last letter or digit
const APPLE_MUSIC_PLAYLIST_LINK = new RegExp(String.raw`${APPLE_MUSIC_LINK.source}\/([^\s/?#]+)\/playlist\/(?:[^\s/?#]+\/)?([\w.-]*[\da-z])`, 'i');
const STOREFRONT = /^[a-z]{2}$/;
// Its case matters: Apple Music has another playlist, or none, under the same letters in another case
const APPLE_MUSIC_PLAYLIST_ID = /^pl\.[\dA-Za-z-]+$/;

/** The playlist id in a ListenBrainz playlist's uri; undefined for any other uri. */
export function listenBrainzPlaylistId(uri: string): string | undefined {
    return uri.startsWith(LISTENBRAINZ_PLAYLIST) ? uri.slice(LISTENBRAINZ_PLAYLIST.length) : undefined;
}

/** The storefront and playlist id in an Apple Music playlist's uri, for the loader to check; undefined for any other uri. */
export function appleMusicPlaylistRef(uri: string): { storefront: string; id: string } | undefined {
    if (!uri.startsWith(APPLE_MUSIC_PLAYLIST))
        return undefined;

    const [storefront = '', ...id] = uri.slice(APPLE_MUSIC_PLAYLIST.length).split(':');

    return { storefront, id: id.join(':') };
}

/** Whether a storefront and an id have the shapes an Apple Music playlist's address holds. */
export function isAppleMusicPlaylistRef(storefront: string, id: string) {
    return STOREFRONT.test(storefront) && APPLE_MUSIC_PLAYLIST_ID.test(id);
}

/** Whether a text holds an address on Apple Music, a playlist's or any other. */
export function isAppleMusicLink(text: string) {
    return APPLE_MUSIC_LINK.test(text);
}

/** The uri of what a pasted text names: its first ListenBrainz playlist link's when that holds a playlist id, else its first Apple Music playlist link's when that holds a storefront and a playlist id, else its first Spotify link's or uri's; undefined with none. */
export function toSourceUri(text: string): string | undefined {
    const listenBrainzId = LISTENBRAINZ_PLAYLIST_LINK.exec(text)?.[1];
    // Lower case: one playlist is saved under one id, however its link was typed
    if (isMusicBrainzId(listenBrainzId))
        return `${LISTENBRAINZ_PLAYLIST}${listenBrainzId.toLowerCase()}`;

    const [, storefront = '', appleMusicId = ''] = APPLE_MUSIC_PLAYLIST_LINK.exec(text) ?? [];
    if (isAppleMusicPlaylistRef(storefront.toLowerCase(), appleMusicId))
        return `${APPLE_MUSIC_PLAYLIST}${storefront.toLowerCase()}:${appleMusicId}`;

    const spotify = spotifyLinkParts(text);

    return spotify && `spotify:${spotify.kind}:${spotify.id}`;
}

/** The source a saved item's uri names; undefined for an item of no source, such as Plex media. */
export function sourceOf(uri: string): Source | undefined {
    if (uri.startsWith(LISTENBRAINZ_PLAYLIST))
        return 'listenbrainz';

    if (uri.startsWith(APPLE_MUSIC_PLAYLIST))
        return 'applemusic';

    return uri.startsWith('spotify:') ? 'spotify' : undefined;
}

/** The source of a loaded album or playlist: Spotify, unless it names another. */
export function sourceOfLoaded(loaded: GetSpotifyAlbum | GetSpotifyPlaylist): Source {
    return ('source' in loaded && loaded.source) || 'spotify';
}

/** A track's public page and the site it is on: MusicBrainz's recording for a ListenBrainz track; undefined for an id with no page. */
export function trackLink(source: Source, id: string): { site: string; url: string } | undefined {
    if (source === 'listenbrainz')
        return isMusicBrainzId(id) ? { site: 'MusicBrainz', url: `https://musicbrainz.org/recording/${id}` } : undefined;

    // With no storefront named, Apple sends this address on to the song's page in one
    if (source === 'applemusic')
        return isAppleMusicId(id) ? { site: 'Apple Music', url: `https://music.apple.com/song/${id}` } : undefined;

    const [url] = spotifyLinks('track', [extractTrackId(id)]);

    return url ? { site: 'Spotify', url } : undefined;
}
