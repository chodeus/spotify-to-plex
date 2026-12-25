import { compareTitles } from "@spotify-to-plex/music-search/utils/compareTitles";
import { TidalMusicSearchTrack } from "../types/TidalMusicSearchTrack";
import { plainIsrc } from "./plainIsrc";
import { getTracks } from "./tidal/getTracks";

/** Every copy that Tidal has under this ISRC, those on the wanted album first. */
export async function searchByIsrc(track: TidalMusicSearchTrack) {
    const isrc = plainIsrc(track.isrc);
    if (!isrc)
        return [];

    const onAlbum = (title: string) => Number(compareTitles(title, track.album).match);

    const copies = await getTracks({ 'filter[isrc]': isrc });

    return copies.sort((a, b) => onAlbum(b.album.title) - onAlbum(a.album.title));
}
