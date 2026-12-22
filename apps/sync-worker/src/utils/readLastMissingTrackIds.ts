import { PLAYLISTS_QUEUE_FILE, readMissingSlskdTracks } from "./readMissingSlskdTracks";

/** Ids of the tracks in the playlists job's missing list; empty before the first list, and when it cannot be read. */
export function readLastMissingTrackIds() {
    try {
        return new Set(readMissingSlskdTracks([PLAYLISTS_QUEUE_FILE]).map(track => track.spotify_id));
    } catch (e) {
        // Not thrown: the run would stop before it writes the list anew
        console.log(`⚠️  ${e instanceof Error ? e.message : String(e)}: a track Plex cannot search this run does not keep its missing status`);

        return new Set<string>();
    }
}
