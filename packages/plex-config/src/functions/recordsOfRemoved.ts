import { SavedItem } from '@spotify-to-plex/shared-types/spotify/SavedItem';
import { readJSON } from '../utils/fileUtils';

/** Those of the records whose item is no longer in the app: what was made in Plex for it stays there. */
export async function recordsOfRemoved<T extends { readonly id: string }>(records: readonly T[]) {
    const saved = await readJSON<SavedItem[]>('spotify_saved_items.json');

    return saved ? records.filter(record => !saved.some(item => item.id === record.id)) : [];
}
