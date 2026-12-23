import type { Track } from "@spotify-to-plex/shared-types/spotify/Track";
import { isAppleMusicId, isMusicBrainzId } from "@spotify-to-plex/shared-utils/sources/ids";

/** Where the analyzer page keeps the track id in its field. */
export const ANALYZER_TRACK_ID_KEY = 'spotify-test-track-id';
const ANALYZER_TRACKS_KEY = 'spotify-test-tracks';
// More than one analyzer tab can be open: each still finds its track while it is among the last handed over
const HANDED_KEPT = 50;

/** Hands a playlist page's track to the analyzer page: its id for the field, and the track itself. */
export function handToAnalyzer(track: Track) {
    localStorage.setItem(ANALYZER_TRACK_ID_KEY, track.id);
    const handed = [track, ...handedTracks().filter(({ id }) => id !== track.id)].slice(0, HANDED_KEPT);
    localStorage.setItem(ANALYZER_TRACKS_KEY, JSON.stringify(handed));
}

/** The track to analyze: the handed one with this id, else the one Spotify has under it; a MusicBrainz or Apple Music id with no handed track is refused. */
export async function trackToAnalyze(id: string, fromSpotify: (id: string) => Promise<Track>): Promise<Track> {
    const handed = handedTracks().find(track => track.id === id);
    if (handed)
        return handed;

    if (isMusicBrainzId(id) || isAppleMusicId(id))
        throw new Error('Only a Spotify track can be looked up by its id. A track from another source is analyzed from its playlist page, with the "Song not found" icon on its row.');

    return fromSpotify(id);
}

function handedTracks(): Track[] {
    let tracks: unknown;
    try {
        tracks = JSON.parse(localStorage.getItem(ANALYZER_TRACKS_KEY) ?? '[]');
    } catch {
        return [];
    }

    return Array.isArray(tracks) ? tracks.filter(Boolean) : [];
}
