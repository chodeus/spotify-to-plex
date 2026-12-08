import { SearchResponse } from "@spotify-to-plex/plex-music-search/types/SearchResponse";

/** Folds a search into the cached results, in Spotify's order. A re-checked link is only replaced by a match. */
export function mergeSearchResults(cached: SearchResponse[], searched: SearchResponse[], recheck: { id: string }[], order: { id: string }[]) {
    const isRecheck = (spotifyId: string) => recheck.some(track => track.id == spotifyId);
    const cachedByIsrc = (spotifyId: string) => cached.some(item => item.id == spotifyId && item.matched_by == 'isrc');

    // A re-check that finds nothing keeps its cached tracks, and an ISRC link is the exact
    // recording, so only another ISRC match replaces it - never a title match
    const keepsCached = (item: SearchResponse) => isRecheck(item.id)
        && (item.result.length == 0 || (cachedByIsrc(item.id) && item.matched_by != 'isrc'));
    const found = searched.filter(item => !keepsCached(item));

    // Every listing of a track takes its best answer: the last match (the link add() saves), a cached link with
    // tracks, its cached entry, an answered search, a failed one. A listing with no id keeps its own search
    const hasTracks = (item: SearchResponse) => item.result.length > 0;
    const ranked = [...found.filter(hasTracks).reverse(), ...cached.filter(hasTracks), ...cached, ...found.filter(item => !item.failed), ...found];
    const best = new Map<string, SearchResponse>();

    for (const item of ranked) {
        if (item.id && !best.has(item.id))
            best.set(item.id, item);
    }
    const unnamed = found.filter(item => !item.id);
    const merged = order.flatMap(track => (track.id ? best.get(track.id) : unnamed.shift()) ?? []);

    // Confirmed for another week, unless a Plex request failed: then it stays due
    const confirmed = searched
        .filter(item => keepsCached(item) && !item.failed)
        .map(item => item.id);

    return { merged, found, confirmed };
}
