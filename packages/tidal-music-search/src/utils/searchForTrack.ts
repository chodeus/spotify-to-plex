import { getTracksByIds } from "./tidal/getTracksByIds";
import { searchIds } from "./tidal/searchIds";

export async function searchForTrack(artist: string, track: string) {
    const ids = await searchIds(`${artist} ${track}`, 'tracks');

    if (track.includes(':'))
        ids.push(...await searchIds(track.slice(track.indexOf(':') + 1), 'tracks'));

    return getTracksByIds([...new Set(ids)]);
}
