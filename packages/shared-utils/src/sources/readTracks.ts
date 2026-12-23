import type { Track } from '@spotify-to-plex/shared-types/spotify/Track';

type Read = { track: Track; cover?: string };
// What the messages name: the source, its word for a track's id ("song id") and the playlist's id
type Named = { source: string; trackId: string; playlist: string };

/** The tracks a source's rows give. A row that gives none is left out and counted in the log; it throws when there are rows and none gives a track. */
export function readTracks<Row>(rows: Row[], readTrack: (row: Row) => Read | undefined, { source, trackId, playlist }: Named): Read[] {
    const read = rows.flatMap(row => readTrack(row) ?? []);
    const leftOut = rows.length - read.length;
    // Every row unreadable is a failed read: an empty list would be recorded as a sync with nothing missing
    if (leftOut > 0 && read.length === 0)
        throw new Error(`${source} gave no title or ${trackId} for any of the ${rows.length} tracks of playlist ${playlist}`);

    if (leftOut > 0)
        console.log(`${source} gave no title or ${trackId} for ${leftOut} of the ${rows.length} tracks of playlist ${playlist}; left out`);

    return read;
}
