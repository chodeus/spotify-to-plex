import { durationsDiffer } from "@spotify-to-plex/shared-utils/music/durationSimilarity";
import { TidalMusicSearchTrack } from "../types/TidalMusicSearchTrack";
import { TidalTrack } from "../types/TidalTrack";
import { plainIsrc } from "./plainIsrc";

/** The copies of exactly the wanted recording, by ISRC. Labels put one code on a radio edit and the album cut, so the length has to fit too. */
export function sameRecording({ isrc, duration_ms }: TidalMusicSearchTrack, tracks: TidalTrack[]) {
    const wanted = plainIsrc(isrc);

    return wanted ? tracks.filter(track => plainIsrc(track.isrc) === wanted && !durationsDiffer(duration_ms, track.duration_ms)) : [];
}
