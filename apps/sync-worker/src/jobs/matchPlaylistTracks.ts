import { search as plexMusicSearch } from "@spotify-to-plex/plex-music-search/functions/search";
import { PlexMusicSearchConfig } from "@spotify-to-plex/plex-music-search/types/PlexMusicSearchConfig";
import { SearchResponse } from "@spotify-to-plex/plex-music-search/types/SearchResponse";
import { Track as SpotifyTrack } from "@spotify-to-plex/shared-types/spotify/Track";
import { getCachedPlexTracks, RecheckMode } from "../utils/getCachedPlexTracks";
import { isUnanswered } from "../utils/isUnanswered";
import { matchByIsrc } from "../utils/matchByIsrc";
import { mergeSearchResults } from "../utils/mergeSearchResults";

export type { RecheckMode } from "../utils/getCachedPlexTracks";

/** Matches tracks by the playlist sync's rules and saves the links. The playlist page runs it too. */
export async function matchPlaylistTracks(config: PlexMusicSearchConfig, tracks: SpotifyTrack[], recheckMode: RecheckMode = 'due') {
    // A track listed twice is looked up and searched once, so its listings cannot get different answers
    const listedOnce = onePerTrack(tracks);
    const { result: cached, add, markChecked, recheck, standIns } = await getCachedPlexTracks(config, { tracks: listedOnce }, recheckMode);
    const toSearchItems = listedOnce.filter(track => !cached.some(item => item.id === track.id));
    const searchItems = [...toSearchItems, ...recheck];
    // Merged even with nothing to search: every listing of a track takes its one cached entry
    if (searchItems.length == 0)
        return withAnswered(mergeSearchResults(cached, [], [], tracks).merged, standIns, searchItems);

    console.log(`Searching for ${toSearchItems.length} tracks, re-checking ${recheck.length} cached links`);
    const searchResult = await matchByIsrc(config, await plexMusicSearch(config, searchItems), searchItems);
    const { merged, found, confirmed } = mergeSearchResults(cached, searchResult, recheck, tracks);

    add(found, 'plex');
    markChecked(confirmed);

    return withAnswered(merged, standIns, searchItems);
}

// A track with no id cannot be told from another, so each keeps its own search
function onePerTrack(tracks: SpotifyTrack[]) {
    const seen = new Set<string>();

    return tracks.filter(track => {
        if (!track.id)
            return true;

        if (seen.has(track.id))
            return false;

        seen.add(track.id);

        return true;
    });
}

// answered: what the page shows; a track left out reads there as not loaded rather than missing.
// searched: the tracks the missing lists judge, re-checked links included; a hand pick is never one
function withAnswered(result: SearchResponse[], standIns: Map<string, string>, searched: SpotifyTrack[]) {
    return { result, standIns, searched, answered: result.filter(item => !isUnanswered(item, standIns)) };
}
