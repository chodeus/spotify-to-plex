import { searchAlbum } from "@spotify-to-plex/plex-music-search/functions/searchAlbum";
import { PlexMusicSearchConfig } from "@spotify-to-plex/plex-music-search/types/PlexMusicSearchConfig";
import { SearchResponse } from "@spotify-to-plex/plex-music-search/types/SearchResponse";
import { preferHandPicks } from "@spotify-to-plex/plex-music-search/utils/preferHandPicks";
import { Track as SpotifyTrack } from "@spotify-to-plex/shared-types/spotify/Track";
import { getCachedPlexTracks } from "../utils/getCachedPlexTracks";
import { isUnanswered } from "../utils/isUnanswered";

/** Matches an album's tracks as the album sync does: its search, with each hand pick and ISRC link in place of the search's match. The album page runs it too. */
export async function matchAlbumTracks(config: PlexMusicSearchConfig, tracks: SpotifyTrack[]) {
    const searched: SearchResponse[] = await searchAlbum(config, tracks);
    const { result: cached, add, manual, manualUnanswered, standIns } = await getCachedPlexTracks(config, { tracks });
    // An ISRC link names the exact recording: like a hand pick, a title match must not replace it (mergeSearchResults' rule)
    const isrcLinks = cached.filter(item => item.matched_by == 'isrc' && item.result.length > 0);

    // Plex left the album, a hand pick or an ISRC link unanswered: the result says nothing about the album, so it must not be saved
    const unanswered = manualUnanswered
        || searched.some(item => item.failed)
        || cached.some(item => item.matched_by == 'isrc' && isUnanswered(item, standIns));

    return { result: preferHandPicks(searched, [...isrcLinks, ...manual]), add, unanswered };
}
