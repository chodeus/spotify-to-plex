// Pure: the web client imports this, so nothing here may touch node:fs
import type { GetSpotifyAlbum } from '@spotify-to-plex/shared-types/spotify/GetSpotifyAlbum';
import type { GetSpotifyPlaylist } from '@spotify-to-plex/shared-types/spotify/GetSpotifyPlaylist';
import { extractTrackId } from '../spotify/extractTrackId';
import { spotifyLinks } from '../spotify/spotifyLink';
import { isMusicBrainzId } from './ids';

export type Source = 'spotify' | NonNullable<GetSpotifyPlaylist['source']>;

const LISTENBRAINZ_PLAYLIST = 'listenbrainz:playlist:';

/** The playlist id in a ListenBrainz playlist's uri; undefined for any other uri. */
export function listenBrainzPlaylistId(uri: string): string | undefined {
    return uri.startsWith(LISTENBRAINZ_PLAYLIST) ? uri.slice(LISTENBRAINZ_PLAYLIST.length) : undefined;
}

/** The source a saved item's uri names; undefined for an item of no source, such as Plex media. */
export function sourceOf(uri: string): Source | undefined {
    if (uri.startsWith(LISTENBRAINZ_PLAYLIST))
        return 'listenbrainz';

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

    const [url] = spotifyLinks('track', [extractTrackId(id)]);

    return url ? { site: 'Spotify', url } : undefined;
}
