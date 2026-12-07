import { search as plexMusicSearch } from "@spotify-to-plex/plex-music-search/functions/search";
import { PlexMusicSearchConfig } from "@spotify-to-plex/plex-music-search/types/PlexMusicSearchConfig";
import { SearchResponse } from "@spotify-to-plex/plex-music-search/types/SearchResponse";
import { Track as SpotifyTrack } from "@spotify-to-plex/shared-types/spotify/Track";
import { getCachedPlexTracks } from "../utils/getCachedPlexTracks";
import { isUnanswered } from "../utils/isUnanswered";
import { matchByIsrc } from "../utils/matchByIsrc";
import { mergeSearchResults } from "../utils/mergeSearchResults";

/** Matches tracks as the playlist sync does and saves the links. The playlist page runs it too, so both agree. */
export async function matchPlaylistTracks(config: PlexMusicSearchConfig, tracks: SpotifyTrack[], recheckAll = false) {
    const { result: cached, add, markChecked, recheck, standIns } = await getCachedPlexTracks(config, { tracks }, recheckAll);
    const toSearchItems = tracks.filter(track => !cached.some(item => item.id === track.id));
    const searchItems = [...toSearchItems, ...recheck];
    if (searchItems.length == 0)
        return withAnswered(cached, standIns, toSearchItems);

    console.log(`Searching for ${toSearchItems.length} tracks, re-checking ${recheck.length} cached links`);
    const searchResult = await matchByIsrc(config, await plexMusicSearch(config, searchItems), searchItems);
    const { merged, found, confirmed } = mergeSearchResults(cached, searchResult, recheck, tracks);

    add(found, 'plex');
    markChecked(confirmed);

    return withAnswered(merged, standIns, toSearchItems);
}

// answered: what the page shows; a track left out reads there as not loaded rather than missing
function withAnswered(result: SearchResponse[], standIns: Map<string, string>, toSearchItems: SpotifyTrack[]) {
    return { result, standIns, toSearchItems, answered: result.filter(item => !isUnanswered(item, standIns)) };
}
