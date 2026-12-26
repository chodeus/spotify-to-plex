import { TidalTrack } from "../../types/TidalTrack";
import { getTracks } from "./getTracks";

// The most that Tidal takes in one request
const PER_REQUEST = 20;

/** The songs with these ids. */
export async function getTracksByIds(ids: string[]) {
    const tracks: TidalTrack[] = [];

    for (let i = 0; i < ids.length; i += PER_REQUEST)
        tracks.push(...await getTracks({ 'filter[id]': ids.slice(i, i + PER_REQUEST) }));

    return tracks;
}
