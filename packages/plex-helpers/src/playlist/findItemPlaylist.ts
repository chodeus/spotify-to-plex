import { AxiosRequest } from '@spotify-to-plex/http-client/AxiosRequest';
import { getPlaylists } from '@spotify-to-plex/plex-config/functions/getPlaylists';
import { leftByRemoved } from '@spotify-to-plex/plex-config/functions/leftByRemoved';
import { GetPlaylistResponse } from '@spotify-to-plex/shared-types/plex/GetPlaylistResponse';
import { Playlist } from '@spotify-to-plex/shared-types/plex/Playlist';
import { getAPIUrl } from '@spotify-to-plex/shared-utils/utils/getAPIUrl';
import { handleOneRetryAttempt } from '../retry';
import { sameTitle } from '../utils/sameTitle';

const isAlbum = (item: { readonly type: string }) => item.type === 'spotify-album';

/** The item's playlist that the token's Plex account sees: its recorded one, else one this app made under its title for an item of its kind since removed. */
export async function findItemPlaylist(plex: { readonly uri: string, readonly token: string }, id: string): Promise<Playlist | undefined> {
    const { data: records = [] } = await getPlaylists();
    const recorded = records.find(record => record.id === id)?.plex;
    const { left, item, takesOver } = await leftByRemoved(id, records);
    const free = takesOver && item ? left.filter(record => isAlbum(record) === isAlbum(item)) : [];
    if (!recorded && free.length === 0)
        return undefined;

    const url = getAPIUrl(plex.uri, `/playlists`);
    const result = await handleOneRetryAttempt<GetPlaylistResponse>(() => AxiosRequest.get(url, plex.token));
    const playlists: Playlist[] = result.data.MediaContainer.Metadata ?? [];

    // Never one the app did not make: a sync replaces the songs
    return playlists.find(playlist => playlist.ratingKey == recorded)
        ?? playlists.find(playlist => free.some(record => record.plex == playlist.ratingKey) && sameTitle(playlist.title, item?.title ?? ''));
}
