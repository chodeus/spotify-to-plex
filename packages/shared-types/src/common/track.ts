export type TrackLink = {
    spotify_id: string
    // Chosen by a person, so the duration guard must leave it alone
    manual?: boolean
    // Matched on the ISRC's MusicBrainz track id, so the title-based version check must leave it alone
    plex_matched_by?: 'isrc'
    plex_id?: string[]
    // When a search last confirmed plex_id (ms); a week later the link is searched again
    plex_checked_at?: number
    tidal_id?: string[]
    // The country that tidal_id was found for; none when no country was set, or when an older version saved it
    tidal_country?: string
    slskd_files?: {
        username: string;
        filename: string;
        size: number;
    }[]
}