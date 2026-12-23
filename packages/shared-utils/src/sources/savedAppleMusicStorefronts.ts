import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SavedItem } from '@spotify-to-plex/shared-types/spotify/SavedItem';
import { getStorageDir } from '../utils/getStorageDir';
import { appleMusicPlaylistRef, isAppleMusicPlaylistRef } from './sourceLinks';

/** The storefront of each saved Apple Music playlist, once; none when nothing is saved. A saved items file that cannot be read throws, as it does for the sync. */
export function savedAppleMusicStorefronts(): string[] {
    const path = join(getStorageDir(), 'spotify_saved_items.json');
    const items: SavedItem[] = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : [];
    const refs = items.flatMap(item => appleMusicPlaylistRef(item.uri) ?? []);

    return [...new Set(refs.filter(ref => isAppleMusicPlaylistRef(ref.storefront, ref.id)).map(ref => ref.storefront))];
}
