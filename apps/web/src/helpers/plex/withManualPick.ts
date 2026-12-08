import type { SearchResponse } from '@spotify-to-plex/plex-music-search/types/SearchResponse';

/** The page's matches with a hand pick as its track's match; a track with no entry, as when Plex did not answer for it, gets the pick's. */
export function withManualPick(tracks: SearchResponse[], pick: SearchResponse) {
    if (!tracks.some(item => item.id === pick.id))
        return [...tracks, pick];

    return tracks.map(item => (item.id === pick.id ? { ...item, result: pick.result } : item));
}
