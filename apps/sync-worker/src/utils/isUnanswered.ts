import { SearchResponse } from "@spotify-to-plex/plex-music-search/types/SearchResponse";

/** No match only because a lookup went unanswered: a Plex or MusicBrainz search, or the saved link's while a stand-in holds the track. */
export function isUnanswered(item: SearchResponse, standIns: ReadonlyMap<string, string>) {
    return item.result.length == 0 && (item.failed === true || standIns.has(item.id));
}
