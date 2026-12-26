import { PlaylistItem } from '../types/PlaylistItem';
import { getPlaylists } from './getPlaylists';
import { writeJSON } from '../utils/fileUtils';

/** Records the Plex playlist of an item: an item has one, and no other item keeps it. */
export async function addPlaylist(playlist: PlaylistItem) {
    const { data = [] } = await getPlaylists();
    if (data.some(item => item.id === playlist.id && item.plex === playlist.plex))
        return;

    await writeJSON('playlists.json', { data: [...data.filter(item => item.id !== playlist.id && item.plex !== playlist.plex), playlist] });
}
