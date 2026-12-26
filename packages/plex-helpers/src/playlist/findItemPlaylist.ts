import { AxiosRequest } from '@spotify-to-plex/http-client/AxiosRequest';
import { getPlaylists } from '@spotify-to-plex/plex-config/functions/getPlaylists';
import { recordsOfRemoved } from '@spotify-to-plex/plex-config/functions/recordsOfRemoved';
import { readJSON } from '@spotify-to-plex/plex-config/utils/fileUtils';
import { GetPlaylistResponse } from '@spotify-to-plex/shared-types/plex/GetPlaylistResponse';
import { Playlist } from '@spotify-to-plex/shared-types/plex/Playlist';
import { SavedItem } from '@spotify-to-plex/shared-types/spotify/SavedItem';
import { getAPIUrl } from '@spotify-to-plex/shared-utils/utils/getAPIUrl';
import { handleOneRetryAttempt } from '../retry';

/** The item's playlist that the token's Plex account sees: its recorded one, else one this app made under its title for an item since removed. */
export async function findItemPlaylist(plex: { readonly uri: string, readonly token: string }, id: string): Promise<Playlist | undefined> {
    const { data: records = [] } = await getPlaylists();
    const recorded = records.find(record => record.id === id)?.plex;
    const removed = await recordsOfRemoved(records);
    if (!recorded && removed.length === 0)
        return undefined;

    const url = getAPIUrl(plex.uri, `/playlists`);
    const result = await handleOneRetryAttempt<GetPlaylistResponse>(() => AxiosRequest.get(url, plex.token));
    const playlists: Playlist[] = result.data.MediaContainer.Metadata ?? [];
    const own = playlists.find(playlist => playlist.ratingKey == recorded);
    if (own)
        return own;

    const saved = await readJSON<SavedItem[]>('spotify_saved_items.json');
    const title = saved?.find(item => item.id === id)?.title;

    // Never one the app did not make: a sync replaces the songs
    return playlists.find(playlist => playlist.title === title && removed.some(({ plex: key }) => key == playlist.ratingKey));
}
