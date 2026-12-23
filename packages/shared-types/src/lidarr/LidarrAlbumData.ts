export type LidarrAlbumData = {
    artist_name: string;
    album_name: string;
    // The album's id at its source: Spotify's, a MusicBrainz release id from ListenBrainz, or Apple Music's
    spotify_album_id: string;
    // Under a Spotify or Apple Music id: the MusicBrainz release another source listed the album by, matched by the names of one of the id's listings
    musicbrainz_release_id?: string;
};
