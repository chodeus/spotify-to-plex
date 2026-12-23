import type { GetSpotifyPlaylist } from '@spotify-to-plex/shared-types/spotify/GetSpotifyPlaylist';
import { getAppleMusicPlaylist } from '../applemusic/getAppleMusicPlaylist';
import { getListenBrainzPlaylist } from '../listenbrainz/getListenBrainzPlaylist';
import { appleMusicPlaylistRef, listenBrainzPlaylistId } from './sourceLinks';

/** The playlist behind a uri of another source than Spotify, read without Spotify credentials; undefined for any other uri. */
export async function loadExternalPlaylist(uri: string): Promise<GetSpotifyPlaylist | undefined> {
    const listenBrainzId = listenBrainzPlaylistId(uri);
    if (listenBrainzId !== undefined)
        return getListenBrainzPlaylist(listenBrainzId);

    const appleMusic = appleMusicPlaylistRef(uri);

    return appleMusic && getAppleMusicPlaylist(appleMusic.storefront, appleMusic.id);
}
