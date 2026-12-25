import type { PlexTrack } from '@spotify-to-plex/plex-music-search/types/PlexTrack';
import type { Track } from '@spotify-to-plex/shared-types/spotify/Track';
import type { SongMatch } from './plex/withManualPick';

/** Each track's matches, by its id: a playlist can hold a song twice. */
export type Matches = ReadonlyMap<string, SongMatch>;

/** The song in Plex that stands for a track: the one picked by hand, else the best match. */
export function songFor(match?: SongMatch): PlexTrack | undefined {
    return match?.result.find(({ id }) => id === match.picked) ?? match?.result[0];
}

/** The tracks by what is left to do for them. notLoaded: those with no answer from Plex. toReview: each song once, as one pick settles it. */
export function sortOut(tracks: Track[], matches: Matches) {
    const left = { notLoaded: [] as Track[], missing: [] as Track[], toReview: [] as Track[] };

    for (const track of tracks) {
        const match = matches.get(track.id);
        if (!match)
            left.notLoaded.push(track);
        else if (match.result.length === 0)
            left.missing.push(track);
        else if (match.result.length > 1 && !match.picked && !left.toReview.some(({ id }) => id === track.id))
            left.toReview.push(track);
    }

    return left;
}

/** The tracks with the text in their own title, artists or album, or in those of a match. */
export function searchTracks(tracks: Track[], matches: Matches, text: string) {
    const search = text.trim().toLowerCase();
    if (!search)
        return tracks;

    return tracks.filter(({ id, title, album, artists }) => {
        const found = matches.get(id)?.result.flatMap(song => [song.title, song.artist?.title, song.album?.title]) ?? [];

        return [title, album, ...artists, ...found].some(value => value?.toLowerCase().includes(search));
    });
}

/** What goes to Plex, in the playlist's own order, and each song's title by the key it is sent under. */
export function plexItems(tracks: Track[], matches: Matches) {
    const titles = new Map<string, string>();
    const items = tracks.flatMap(track => {
        const song = songFor(matches.get(track.id));
        if (!song)
            return [];

        titles.set(song.id, track.title);

        return [{ key: song.id, source: song.source }];
    });

    return { items, titles };
}

const NAMED = 10;

/** The titles of the songs that Plex refused: "Take On Me, Tainted Love", the first ten of many. */
export function refusedTitles(refused: string[], titles: ReadonlyMap<string, string>) {
    const named = refused.slice(0, NAMED).map(key => titles.get(key) ?? key)
        .join(', ');

    return refused.length > NAMED ? `${named} and ${refused.length - NAMED} more` : named;
}

/** "1 song", "12 songs" */
export const songCount = (count: number) => `${count} song${count === 1 ? '' : 's'}`;

/** Where the web app serves the song's picture, else its album's; undefined when Plex has neither. */
export function songPicture({ image, album }: PlexTrack) {
    const path = [image, album?.image].find(value => !!value && !value.includes('rovicorp'));

    return path && `/api/plex/image?path=${encodeURIComponent(path)}`;
}
