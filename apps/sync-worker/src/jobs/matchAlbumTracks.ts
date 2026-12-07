import { searchAlbum } from "@spotify-to-plex/plex-music-search/functions/searchAlbum";
import { PlexMusicSearchConfig } from "@spotify-to-plex/plex-music-search/types/PlexMusicSearchConfig";
import { preferHandPicks } from "@spotify-to-plex/plex-music-search/utils/preferHandPicks";
import { Track as SpotifyTrack } from "@spotify-to-plex/shared-types/spotify/Track";
import { getCachedPlexTracks } from "../utils/getCachedPlexTracks";

/** Matches an album's tracks as the album sync does: its search, with each hand pick in place of the search's match. The album page runs it too. */
export async function matchAlbumTracks(config: PlexMusicSearchConfig, tracks: SpotifyTrack[]) {
    const searched = await searchAlbum(config, tracks);
    const { add, manual, manualUnanswered } = await getCachedPlexTracks(config, { tracks });

    return { result: preferHandPicks(searched, manual), add, manualUnanswered };
}
