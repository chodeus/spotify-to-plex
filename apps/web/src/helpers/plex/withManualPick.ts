import type { SearchResponse } from '@spotify-to-plex/plex-music-search/types/SearchResponse';

/** A song's matches in Plex. picked: the one of them that was picked by hand. */
export type SongMatch = SearchResponse & { picked?: string };

/** The page's matches with a hand pick as its track's match; a track with no entry, as when Plex did not answer for it, gets the pick's. */
export function withManualPick(tracks: SearchResponse[], pick: SearchResponse) {
    if (!tracks.some(item => item.id === pick.id))
        return [...tracks, pick];

    return tracks.map(item => (item.id === pick.id ? { ...item, result: pick.result } : item));
}
