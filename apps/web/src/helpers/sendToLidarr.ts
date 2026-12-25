import type { UnmappedAlbum } from '@spotify-to-plex/shared-types/lidarr/UnmappedAlbum';
import axios from 'axios';
import { getErrorMessage } from './errors/getErrorMessage';

export type AlbumToSend = Pick<UnmappedAlbum, 'album_name' | 'artist_name' | 'spotify_album_id'>;

/** Whether Lidarr took the album, and what it said. */
export type LidarrAnswer = { readonly success: boolean; readonly message: string };

export async function sendToLidarr({ spotify_album_id, artist_name, album_name }: AlbumToSend): Promise<LidarrAnswer> {
    try {
        const { data } = await axios.post<LidarrAnswer>('/api/lidarr/send-album', { spotify_album_id, artist_name, album_name });

        return data;
    } catch (error) {
        return { success: false, message: getErrorMessage(error) };
    }
}
