import type { Track } from '@spotify-to-plex/shared-types/spotify/Track';
import type { AlbumToSend } from './sendToLidarr';

/** The songs' albums, each once, without the songs whose album is not known. */
export function albumsOf(tracks: Track[]): AlbumToSend[] {
    const albums = new Map<string, AlbumToSend>();

    for (const { album, album_id, album_artist, artists } of tracks) {
        if (!album_id || album_id === 'unknown')
            continue;

        // A playlist's track artists can be cut at their commas; the album artist is whole, as MusicBrainz names it
        const artist_name = album_artist?.trim() || artists[0] || 'Unknown Artist';
        const album_name = album?.trim() || 'Unknown Album';
        const key = `${artist_name}|${album_name}`;
        if (!albums.has(key))
            albums.set(key, { artist_name, album_name, spotify_album_id: album_id });
    }

    return [...albums.values()];
}
