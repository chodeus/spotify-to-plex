import { SavedItem } from '@spotify-to-plex/shared-types/spotify/SavedItem';
import { readJSON } from '../utils/fileUtils';

/** The saved item, and those of the records whose item is no longer in the app: what was made in Plex for it stays there. */
export async function leftByRemoved<T extends { readonly id: string }>(id: string, records: readonly T[]) {
    const saved = await readJSON<SavedItem[]>('spotify_saved_items.json') ?? [];
    const item = saved.find(savedItem => savedItem.id === id);

    // An item that was only played was not put here by the user, so it takes nothing over
    return { left: records.filter(record => !saved.some(savedItem => savedItem.id === record.id)), item, takesOver: !!item && !item.played };
}
