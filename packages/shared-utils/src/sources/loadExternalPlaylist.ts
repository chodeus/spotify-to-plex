import type { GetSpotifyPlaylist } from '@spotify-to-plex/shared-types/spotify/GetSpotifyPlaylist';
import { getListenBrainzPlaylist } from '../listenbrainz/getListenBrainzPlaylist';
import { listenBrainzPlaylistId } from './sourceLinks';

/** The playlist behind a uri of another source than Spotify, read without Spotify credentials; undefined for any other uri. */
export async function loadExternalPlaylist(uri: string): Promise<GetSpotifyPlaylist | undefined> {
    const listenBrainzId = listenBrainzPlaylistId(uri);

    return listenBrainzId === undefined ? undefined : getListenBrainzPlaylist(listenBrainzId);
}
