import { addPlaylist } from '@spotify-to-plex/plex-config/functions/addPlaylist';
import { getPlaylists } from '@spotify-to-plex/plex-config/functions/getPlaylists';
import { findItemPlaylist } from './findItemPlaylist';

/** findItemPlaylist for a write: a playlist taken over from a removed item is recorded as this item's first. */
export async function claimItemPlaylist(plex: { readonly uri: string, readonly token: string }, id: string) {
    const playlist = await findItemPlaylist(plex, id);
    const { data: records = [] } = await getPlaylists();
    const record = records.find(item => item.plex == playlist?.ratingKey);
    if (record)
        await addPlaylist({ ...record, id });

    return playlist;
}
