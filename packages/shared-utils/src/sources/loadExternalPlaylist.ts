import type { GetSpotifyPlaylist } from '@spotify-to-plex/shared-types/spotify/GetSpotifyPlaylist';
import { getListenBrainzPlaylist } from '../listenbrainz/getListenBrainzPlaylist';

const LISTENBRAINZ_PLAYLIST = 'listenbrainz:playlist:';

/** The playlist behind a uri of another source than Spotify, read without Spotify credentials; undefined for any other uri. */
export async function loadExternalPlaylist(uri: string): Promise<GetSpotifyPlaylist | undefined> {
    if (uri.startsWith(LISTENBRAINZ_PLAYLIST))
        return getListenBrainzPlaylist(uri.slice(LISTENBRAINZ_PLAYLIST.length));

    return undefined;
}
