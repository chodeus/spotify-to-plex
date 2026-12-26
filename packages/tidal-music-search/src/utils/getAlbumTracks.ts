import { TidalTrack } from "../types/TidalTrack";
import { getTracksByIds } from "./tidal/getTracksByIds";
import { tidalGet } from "./tidal/tidalGet";

// No album has so many; an answer that always names a next page must end too
const MAX_PAGES = 50;

/** The songs of an album, and whether Tidal answered for all of them. */
export async function getAlbumTracks(id: string) {
    const results: TidalTrack[] = [];
    let complete = true;
    let next: string | undefined;

    for (let page = 0; page < MAX_PAGES; page++) {
        const cursor = next;
        // Never the page before's: one that Tidal does not answer names no next one
        next = undefined;
        try {
            const { data = [], links } = await tidalGet(`/albums/${id}/relationships/items`, { 'page[cursor]': cursor });
            next = links?.meta?.nextCursor ?? cursorIn(links?.next);
            const songs = data.filter(({ type }) => type !== 'videos');
            results.push(...await getTracksByIds(songs.map(song => song.id)));
        } catch (error) {
            complete = false;
            console.log(`Tidal did not answer for a part of the album ${id}: ${error instanceof Error ? error.message : 'unknown error'}`);
        }

        if (!next)
            break;
    }

    return { results, complete: complete && !next };
}

/** The cursor in Tidal's link to the next page: "/albums/1/relationships/items?page[cursor]=abc". */
function cursorIn(link = '') {
    return new URLSearchParams(link.split('?')[1]).get('page[cursor]') ?? undefined;
}
