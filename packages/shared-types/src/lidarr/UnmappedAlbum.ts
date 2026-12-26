/** Why an album is listed: not in MusicBrainz, not yet in Lidarr's metadata, in Lidarr but its releases not loaded, releases with no status, or its Lidarr album holding another release. */
export type UnmappedStage = 'musicbrainz' | 'lidarr' | 'loading' | 'release_status' | 'shared_album';

/** An album the Lidarr sync could not add or search, kept across runs until Lidarr takes it or it stops being missing. */
export type UnmappedAlbum = {
    spotify_album_id: string;
    artist_name: string;
    album_name: string;
    first_seen: number;
    last_checked: number;
    attempts: number;
    /** Absent in lists written before stages existed, which only held musicbrainz albums. */
    stage?: UnmappedStage;
    /** When a check first found it in MusicBrainz. */
    found_in_musicbrainz?: number;
    /** lidarr and loading only: since when it waits for just that. Absent in lists written before this existed. */
    waiting_since?: number;
    /** release_status only: the MusicBrainz releases to set a status on. */
    releases_without_status?: string[];
    /** shared_album only: the release Lidarr's album holds, and the MusicBrainz group both are in. */
    held_release?: string;
    musicbrainz_release_group_id?: string;
    dismissed?: boolean;
};

/** Keyed by spotify_album_id. */
export type UnmappedAlbums = Record<string, UnmappedAlbum>;
