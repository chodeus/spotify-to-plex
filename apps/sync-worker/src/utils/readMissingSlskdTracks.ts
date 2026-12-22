import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getStorageDir } from "@spotify-to-plex/shared-utils/utils/getStorageDir";
import { SlskdTrackData } from "@spotify-to-plex/shared-types/slskd/SlskdTrackData";

// One file per job, so the albums job cannot overwrite the playlists job's queue
export const PLAYLISTS_QUEUE_FILE = 'missing_tracks_slskd.json';
const QUEUE_FILES = [PLAYLISTS_QUEUE_FILE, 'missing_albums_slskd.json'];

/** The missing tracks in the given queue files, both jobs' by default, one per track id; throws when a file does not parse. */
export function readMissingSlskdTracks(files = QUEUE_FILES) {
    const tracks = new Map<string, SlskdTrackData>();

    for (const file of files) {
        const path = join(getStorageDir(), file);
        if (!existsSync(path))
            continue;

        let parsed: unknown;
        try {
            parsed = JSON.parse(readFileSync(path, 'utf8'));
        } catch (_e) {
            throw new Error(`Failed to parse ${file}`);
        }

        if (!Array.isArray(parsed))
            continue;

        for (const track of parsed as SlskdTrackData[])
            tracks.set(track.spotify_id, track);
    }

    return [...tracks.values()];
}
