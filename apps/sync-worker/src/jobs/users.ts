/* eslint-disable max-depth */
import { getAccessToken } from "@spotify-to-plex/shared-utils/spotify/getAccessToken";
import { refreshAccessTokens } from "@spotify-to-plex/shared-utils/spotify/refreshAccessTokens";
import { getStorageDir } from "@spotify-to-plex/shared-utils/utils/getStorageDir";
import { RecentPlayedContext } from "@spotify-to-plex/shared-types/spotify/RecentPlayedContext";
import { SavedItem } from "@spotify-to-plex/shared-types/spotify/SavedItem";
import { SpotifyCredentials } from "@spotify-to-plex/shared-types/spotify/SpotifyCredentials";
import { SpotifyApi } from "@spotify/web-api-ts-sdk";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { savedItemsHelpers } from "../helpers/savedItemsHelpers";
import { loadSpotifyData } from "../utils/loadSpotifyData";
import { startSyncType } from "../utils/startSyncType";
import { completeSyncType } from "../utils/completeSyncType";
import { errorSyncType } from "../utils/errorSyncType";
import { updateSyncTypeProgress } from "../utils/updateSyncTypeProgress";
import { clearSyncTypeLogs } from "../utils/clearSyncTypeLogs";
import { runExclusive } from "@spotify-to-plex/shared-utils/utils/syncLock";


export async function syncUsers() {
    // A second start while a run is going - two clicks, or by hand during the scheduled run - ends at once
    return runExclusive('users', () => runUsers());
}

/** Whether a Spotify user is connected: false with no file, and with the empty list that removing the last user leaves. */
function hasConnectedUser(credentialsPath: string) {
    if (!existsSync(credentialsPath))
        return false;

    try {
        const users: unknown = JSON.parse(readFileSync(credentialsPath, 'utf8'));

        return !Array.isArray(users) || users.length > 0;
    } catch {
        // Unreadable: the run goes on and reports it
        return true;
    }
}

async function runUsers() {
    const credentialsPath = join(getStorageDir(), 'spotify.json')
    // Not a failure: a throw here stops "Sync All" before the syncs that need no Spotify user
    if (!hasConnectedUser(credentialsPath)) {
        console.log('No Spotify user is connected; nothing to sync for users')

        return;
    }

    // Start sync type logging
    startSyncType('users');
    clearSyncTypeLogs('users');

    try {

        await refreshAccessTokens()
        const credentials: SpotifyCredentials[] = JSON.parse(readFileSync(credentialsPath, 'utf8'))

        const savedItems = savedItemsHelpers()

        for (let i = 0; i < credentials.length; i++) {
        // Update progress
            updateSyncTypeProgress('users', i + 1, credentials.length);

            try {
                const credential = credentials[i];
                if (!credential?.user)
                    continue;

                const { user } = credential;
                if (!user.sync)
                    continue;

                // The settings dialog offers this as a switch of its own and reads
                // it back as off when unset, but nothing here ever asked. Adding a
                // playlist to the sync list is not something to do unrequested:
                // one track played from a shared link was enough to enrol it
                if (!user.recentContext)
                    continue;

                const accessToken = await getAccessToken(user.id)
                if (!accessToken)
                    continue;

                const api = SpotifyApi.withAccessToken(`${process.env.SPOTIFY_API_CLIENT_ID}`, accessToken)

                // Get the last 50 tracks.
                const recentPlayedContexts: RecentPlayedContext[] = []
                const result = await api.player.getRecentlyPlayedTracks(49)

                for (let j = 0; j < result.items.length; j++) {
                    const element = result.items[j];
                
                    if (element?.context && !recentPlayedContexts.some(item => item.uri == element.context.uri)){
                        recentPlayedContexts.push(element.context)
                    }
                }

                const { label, id: userId } = user;

                for (let i = 0; i < recentPlayedContexts.length; i++) {
                    const context = recentPlayedContexts[i];
                    if (!context?.uri || savedItems.items.some(item => item.uri == context.uri))
                        continue;

                    const data = await loadSpotifyData(context.uri, userId, true)
                    if (!data)
                        continue;

                    const { type, id: resultId, title: name, image } = data;
                    const savedItem: SavedItem = {
                        type: type as SavedItem['type'],
                        uri: context.uri,
                        id: resultId,
                        title: name,
                        image,
                        sync: true,
                        sync_interval: "0",
                        label,
                        user: userId
                    }
                    savedItems.add(savedItem);
                }

                // Store saved item
                savedItems.save()
            } catch (e) {
                console.log(e)
            }
        }

        // Mark sync as complete
        completeSyncType('users');
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : 'Unknown error';
        errorSyncType('users', message);
        throw e;
    }
}


function run() {
    console.log(`Start syncing users`)
    syncUsers()
        .then(() => {
            console.log(`Sync complete`)
        })
        .catch((e: unknown) => {
            console.log(e)
        })
}

// Only run if this file is executed directly, not when imported
// eslint-disable-next-line unicorn/prefer-module
if (require.main === module) {
    run();
}