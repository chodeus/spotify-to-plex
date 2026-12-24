import { Track } from './Track';

export type GetSpotifyPlaylist = {
    type: "spotify-playlist";
    id: string;
    added?: boolean
    private?: boolean
    user_id?: string
    title: string;
    user_title?: string
    image: string;
    owner: string;
    /** Set for a playlist that comes from another source than Spotify. */
    source?: 'listenbrainz' | 'applemusic';
    /** Set when the source lists only the playlist's first tracks: how many it lists. */
    first_tracks?: number;
    tracks: Track[];
};