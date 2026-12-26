import { addPlaylist } from '@spotify-to-plex/plex-config/functions/addPlaylist';
import { findItemPlaylist } from './findItemPlaylist';

/** findItemPlaylist for a write: a playlist taken over from a removed item is recorded as this item's first. */
export async function claimItemPlaylist(plex: { readonly uri: string, readonly token: string }, id: string) {
    const playlist = await findItemPlaylist(plex, id);
    if (playlist)
        await addPlaylist({ type: 'playlist', id, plex: playlist.ratingKey });

    return playlist;
}
