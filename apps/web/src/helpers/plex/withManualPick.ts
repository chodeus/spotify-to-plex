import type { SearchResponse } from '@spotify-to-plex/plex-music-search/types/SearchResponse';

/** A song's matches in Plex. picked: the one of them that was picked by hand. */
export type SongMatch = SearchResponse & { picked?: string };

/** The page's matches with a hand pick as its track's match: marked when it is one of them, else in their place. A track with no entry, as when Plex did not answer for it, gets the pick's. */
export function withManualPick(tracks: SongMatch[], pick: SearchResponse): SongMatch[] {
    const [song] = pick.result;
    if (!tracks.some(item => item.id === pick.id))
        return [...tracks, pick];

    return tracks.map(item => {
        if (item.id !== pick.id)
            return item;

        return item.result.some(({ id }) => id === song?.id) ? { ...item, picked: song?.id } : { ...item, result: pick.result, picked: undefined };
    });
}
