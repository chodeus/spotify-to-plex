import type { SearchResponse } from '@spotify-to-plex/plex-music-search/types/SearchResponse';

/** Each track's match by spotify id: the last answer, as a later batch's is the newer one. */
export function matchesById(tracks: SearchResponse[]) {
    return new Map(tracks.map(item => [item.id, item]));
}
