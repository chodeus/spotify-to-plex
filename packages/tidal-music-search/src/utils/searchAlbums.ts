import { TidalAlbum } from "../types/TidalAlbum";
import { searchIds } from "./tidal/searchIds";
import { tidalGet } from "./tidal/tidalGet";

/** The albums that Tidal finds for these words, its best one first. */
export async function searchAlbums(words: string): Promise<TidalAlbum[]> {
    const ids = await searchIds(words, 'albums');
    if (ids.length === 0)
        return [];

    const { data = [], included = [] } = await tidalGet('/albums', { 'filter[id]': ids, include: 'artists' });

    return ids.flatMap(id => {
        const album = data.find(item => item.id === id);
        const title = album?.attributes?.title;
        const artists = (album?.relationships?.artists?.data ?? [])
            .flatMap(artist => included.find(item => item.type === 'artists' && item.id === artist.id)?.attributes?.name ?? []);

        return title ? { id, title, artists } : [];
    });
}
