import type { Track } from '@spotify-to-plex/shared-types/spotify/Track';

/** A song on the list. Its key is its id and which one with that id it is: a playlist can hold a song twice. */
type SongEntry = { readonly key: string; readonly track: Track };

export function songEntries(tracks: Track[]): SongEntry[] {
    const seen = new Map<string, number>();

    return tracks.map(track => {
        const nth = seen.get(track.id) ?? 0;
        seen.set(track.id, nth + 1);

        return { key: `${track.id}#${nth}`, track };
    });
}
