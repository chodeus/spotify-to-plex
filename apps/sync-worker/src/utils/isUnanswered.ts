import { SearchResponse } from "@spotify-to-plex/plex-music-search/types/SearchResponse";

/** No match only because Plex did not answer: its search failed, or the saved link's lookup did and a stand-in holds the track. */
export function isUnanswered(item: SearchResponse, standIns: ReadonlyMap<string, string>) {
    return item.result.length == 0 && (item.failed === true || standIns.has(item.id));
}
