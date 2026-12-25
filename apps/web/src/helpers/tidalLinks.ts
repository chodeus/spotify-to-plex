import type { Track } from '@spotify-to-plex/shared-types/spotify/Track';

/** Each song's ids on Tidal, by its own id. None: Tidal does not have it. No entry: not looked up. */
export type TidalLinks = ReadonlyMap<string, readonly string[]>;

/** The songs by what is known of them on Tidal. */
export function sortByTidal(tracks: Track[], links: TidalLinks) {
    return {
        linked: tracks.filter(({ id }) => !!links.get(id)?.length),
        notThere: tracks.filter(({ id }) => links.get(id)?.length === 0),
        // Each song once: one answer settles it
        notAsked: tracks.filter(({ id }, index) => !links.has(id) && tracks.findIndex(other => other.id === id) === index)
    };
}
