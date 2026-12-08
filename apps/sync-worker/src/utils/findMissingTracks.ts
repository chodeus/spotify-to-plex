import { SearchResponse } from "@spotify-to-plex/plex-music-search/types/SearchResponse";
import { spotifyTrackId } from "./spotifyTrackId";
import { isUnanswered } from "./isUnanswered";

/** Searched tracks Plex has no match for. One Plex could not search, or holds through a stand-in key, keeps the status the last written list gave it. */
export function findMissingTracks<T extends { id: string }>(searched: T[], result: SearchResponse[], lastMissing: Set<string>, standIns: ReadonlyMap<string, string>) {
    return searched.filter(({ id }) => {
        const responses = result.filter(track => track.id == id);
        // A track listed twice is in Plex once any listing matched
        if (responses.some(track => track.result.length > 0))
            return false;

        const wasMissing = lastMissing.has(spotifyTrackId(id) ?? '');

        return responses.some(track => !isUnanswered(track, standIns) || wasMissing);
    });
}
