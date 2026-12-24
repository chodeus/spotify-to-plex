import { generateError } from '@/helpers/errors/generateError';
import { getSpotifyData } from '@spotify-to-plex/shared-utils/spotify/getSpotifyData';
import { loadExternalPlaylist } from '@spotify-to-plex/shared-utils/sources/loadExternalPlaylist';
import { isAppleMusicLink, toSourceUri } from '@spotify-to-plex/shared-utils/sources/sourceLinks';
import { getStorageDir } from '@spotify-to-plex/shared-utils/utils/getStorageDir';
import { BLANK_TITLE } from '@/helpers/plex/playlistWriteError';
import { DEFAULT_SYNC_DAYS, intervalProblem } from '@/helpers/itemSettings';
import type { SavedItem } from '@spotify-to-plex/shared-types/spotify/SavedItem';
import { PLEX_TARGETS } from '@spotify-to-plex/shared-types/spotify/PlexTargets';
import type { SpotifyCredentials } from '@spotify-to-plex/shared-types/spotify/SpotifyCredentials';
import { getById } from '@spotify-to-plex/plex-music-search/functions/getById';
import { getMusicSearchConfig } from "@spotify-to-plex/music-search/functions/getMusicSearchConfig";
import { SpotifyApi } from '@spotify/web-api-ts-sdk';
import type { NextApiRequest, NextApiResponse } from 'next';
import { createRouter } from 'next-connect';
import { existsSync, readFileSync } from 'node:fs';
import { writeJsonFileAtomic } from '@spotify-to-plex/shared-utils/utils/writeJsonFileAtomic';
import { join } from 'node:path';
import { getSettings } from '@spotify-to-plex/plex-config/functions/getSettings';

const NO_LINK_READ = "No playlist or album link could be read from this. A spotify.link short link does not work: open it, and paste the address it leads to.";
const NO_APPLE_MUSIC_PLAYLIST_READ = "No playlist could be read from this Apple Music link. Expected a public playlist's link with its storefront and its id, like https://music.apple.com/us/playlist/todays-hits/pl.f4d106fed2bd41149aaacabb233eb5eb From Apple Music, an album, a song, an artist or a playlist in your own library cannot be added.";

type Refusal = { refused: string };

/** The answer to an added item: every saved item, the new one first. first_tracks: how many tracks its source lists, when that is not all of them. */
export type AddedItemResponse = { items: SavedItem[]; first_tracks?: number };

/** A Spotify playlist's or album's data, read with the app's own credentials; a refusal without them or without data. */
async function spotifyData(uri: string) {
    const { SPOTIFY_API_CLIENT_ID: clientId, SPOTIFY_API_CLIENT_SECRET: clientSecret } = process.env;
    if (!clientId || !clientSecret)
        return { refused: "Spotify Credentials missing. Please add the environment variables to use this feature." };

    const data = await getSpotifyData(SpotifyApi.withClientCredentials(clientId, clientSecret), uri, true);

    return data ?? { refused: "No data found, it might be a private playlist" };
}

/** The item to save for a pasted Spotify, ListenBrainz or Apple Music link, read from its source; a refusal says why there is none. */
async function linkedItem(text: string): Promise<{ item: SavedItem; first_tracks?: number } | Refusal> {
    const uri = toSourceUri(text);
    if (!uri)
        return { refused: isAppleMusicLink(text) ? NO_APPLE_MUSIC_PLAYLIST_READ : NO_LINK_READ };

    const external = await loadExternalPlaylist(uri);
    const data = external ?? await spotifyData(uri);
    if ('refused' in data)
        return data;

    const { id, title, image } = data;
    // getSpotifyData types its kind as any string: an album when it says so, else a playlist
    const type = data.type === 'spotify-album' ? 'spotify-album' : 'spotify-playlist';

    return { item: { type, uri, id, title, image }, first_tracks: external?.first_tracks };
}

const router = createRouter<NextApiRequest, NextApiResponse>()
    .get(
        async (req, res) => {

            const savedItemsPath = join(getStorageDir(), 'spotify_saved_items.json')
            if (!existsSync(savedItemsPath))
                return res.status(200).json([])

            const savedItems: SavedItem[] = JSON.parse(readFileSync(savedItemsPath, 'utf8'))

            const { id } = req.query;
            if (typeof id === 'string') {
                const savedItem = savedItems.find(item => item.id === id)
                if (!savedItem)
                    throw new Error(`Saved item not found ${id}`)

                return res.status(200).json([savedItem])
            }

            return res.status(200).json(savedItems.reverse())
        }
    )
    .post(
        async (req, res) => {
            try {
                const { search, user_id, label, sync } = req.body;
                const query = typeof search === 'string' ? search.trim() : '';
                if (!query)
                    return res.status(400).json({ error: "Search query missing" })

                let savedItem: SavedItem | null = null;
                let firstTracks: number | undefined;
                if (query.startsWith('/library')) {
                    const settings = await getSettings();

                    if (!settings.token || !settings.uri)
                        return res.status(400).json({ error: "Plex not configured" });

                    const musicSearchConfig = await getMusicSearchConfig();

                    const plexConfig = {
                        uri: settings.uri,
                        token: settings.token,
                        musicSearchConfig
                    };

                    const metaData = await getById(plexConfig, query)
                    if (metaData)
                        savedItem = { type: 'plex-media', uri: metaData.id, id: metaData.guid, title: metaData.title, image: `/api/plex/image?path=${encodeURIComponent(metaData.image)}` }
                } else if (query.includes(':liked')) {
                    // Handle {username}:liked pattern
                    const parts = query.split(':');

                    // Validate format is exactly {username}:liked
                    if (parts.length !== 2 || parts[1]?.toLowerCase() !== 'liked') 
                        return res.status(400).json({ error: "Invalid format. Expected: {username}:liked" });

                    const [username] = parts;
                    if (!username) 
                        return res.status(400).json({ error: "Username cannot be empty. Expected: {username}:liked" });

                    // Load spotify.json to validate username
                    const credentialsPath = join(getStorageDir(), 'spotify.json');
                    if (!existsSync(credentialsPath)) 
                        return res.status(400).json({ error: "No Spotify users are currently connected. Please connect a Spotify account first." });

                    const users: SpotifyCredentials[] = JSON.parse(readFileSync(credentialsPath, 'utf8'));

                    // Find user by name (case-insensitive)
                    const matchedUser = users.find(cred =>
                        cred.user.name.toLowerCase() === username.toLowerCase()
                    );

                    if (!matchedUser) {
                        const availableUsernames = users.map(cred => cred.user.name).join(', ');

                        return res.status(400).json({
                            error: `Username "${username}" not found. Available usernames: ${availableUsernames}`
                        });
                    }

                    // Create SavedItem with synthetic URI
                    const userId = matchedUser.user.id;
                    savedItem = {
                        type: 'spotify-playlist',
                        uri: `spotify:liked:${userId}`,
                        id: `liked-${userId}`,
                        title: typeof label === 'string' && label.trim() ? label : 'Liked Songs',
                        image: ''
                    };

                    if (typeof user_id === 'string')
                        savedItem.user = user_id;

                    if (typeof label === 'string')
                        savedItem.label = label;
                } else {
                    const linked = await linkedItem(query);
                    if ('refused' in linked)
                        return res.status(400).json({ error: linked.refused });

                    savedItem = linked.item;
                    firstTracks = linked.first_tracks;
                    if (typeof user_id === 'string')
                        savedItem.user = user_id;

                    if (typeof label === 'string')
                        savedItem.label = label;
                }

                if (!savedItem)
                    return res.status(400).json({ error: "Could not find data to save" })

                // A Plex item is only shown on dashboards: no job syncs it to Plex
                if (sync === true && savedItem.type !== 'plex-media') {
                    savedItem.sync = true;
                    savedItem.sync_interval = DEFAULT_SYNC_DAYS;
                }

                const savedItemsPath = join(getStorageDir(), 'spotify_saved_items.json')
                if (existsSync(savedItemsPath)) {

                    const savedItems: SavedItem[] = JSON.parse(readFileSync(savedItemsPath, 'utf8'))
                    if (savedItems.some(item => item.id === savedItem.id))
                        return res.status(400).json({ error: `${savedItem.title} (id: ${savedItem.id}) is already added.` })

                    savedItems.push(savedItem)
                    writeJsonFileAtomic(savedItemsPath, savedItems)
                } else {
                    writeJsonFileAtomic(savedItemsPath, [savedItem])
                }

                const savedItems: SavedItem[] = JSON.parse(readFileSync(savedItemsPath, 'utf8'))
                const added: AddedItemResponse = { items: savedItems.reverse(), first_tracks: firstTracks };

                return res.status(200).json(added)
            } catch (error: any) {

                const message = error.message || 'Failed to save items'
                res.status(500).json({ error: message });
            }
        })
    .delete(
        async (req, res) => {

            const savedItemsPath = join(getStorageDir(), 'spotify_saved_items.json')
            if (!existsSync(savedItemsPath))
                return res.status(400).json({ error: `No items found` })

            const { id } = req.query
            if (typeof id !== 'string')
                return res.status(400).json({ error: `ID expected but none found` })

            let savedItems: SavedItem[] = JSON.parse(readFileSync(savedItemsPath, 'utf8'))
            if (!savedItems.some(item => item.id === id))
                return res.status(400).json({ error: `Item not found` })


            // Change the imtes
            savedItems = savedItems.filter(item => item.id !== id)
            writeJsonFileAtomic(savedItemsPath, savedItems)

            return res.status(200).json(savedItems.reverse())
        }
    )
    .put(
        async (req, res) => {

            const savedItemsPath = join(getStorageDir(), 'spotify_saved_items.json')
            if (!existsSync(savedItemsPath))
                return res.status(400).json({ error: `No items found` })

            const invalid = invalidUpdate(req.body)
            if (invalid)
                return res.status(400).json({ error: invalid })

            const { ids, label, sync, sync_interval, title, plex_target } = req.body
            const savedItems: SavedItem[] = JSON.parse(readFileSync(savedItemsPath, 'utf8'))

            for (let i = 0; i < ids.length; i++) {
                const saveItem = savedItems.find(item => item.id === ids[i])
                if (!saveItem)
                    return res.status(400).json({ error: `Item not found` })

                // Each on its own: a bulk edit of one must not reset the other on every selected item
                if (typeof sync_interval === 'string')
                    saveItem.sync_interval = sync_interval
                // Without an interval the worker syncs an item in every run, which one already in sync keeps
                else if (sync === true && !saveItem.sync)
                    saveItem.sync_interval ??= DEFAULT_SYNC_DAYS

                if (typeof sync === 'boolean')
                    saveItem.sync = sync

                if (typeof label === 'string')
                    saveItem.label = label;

                if (typeof title === 'string')
                    saveItem.title = title;

                if (plex_target !== undefined) {
                    if (saveItem.type !== 'spotify-playlist')
                        return res.status(400).json({ error: `plex_target applies to playlists only` })

                    saveItem.plex_target = plex_target
                }
            }

            // Change the imtes
            writeJsonFileAtomic(savedItemsPath, savedItems)

            return res.status(200).json(savedItems.reverse())
        }
    )

// Faults in the edit itself, refused before any saved item is read
function invalidUpdate({ ids, title, plex_target, sync_interval }: NextApiRequest['body']) {
    if (!Array.isArray(ids))
        return `Mutliple ids expected as an array`;

    if (plex_target !== undefined && !PLEX_TARGETS.includes(plex_target))
        return `plex_target must be one of: ${PLEX_TARGETS.join(', ')}`;

    const badInterval = typeof sync_interval === 'string' ? intervalProblem(sync_interval) : undefined;
    if (badInterval)
        return badInterval;

    // Plex would name the playlist or collection with nothing readable
    return typeof title === 'string' && !title.trim() ? BLANK_TITLE : undefined;
}

export default router.handler({
    onError: (err: unknown, req: NextApiRequest, res: NextApiResponse) => {
        generateError(req, res, "Spotify import", err);
    },
});


