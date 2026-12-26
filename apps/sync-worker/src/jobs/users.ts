import { describeHttpError } from '@spotify-to-plex/http-client/describeHttpError';
import { addsRecentlyPlayed } from "@spotify-to-plex/shared-utils/spotify/addsRecentlyPlayed";
import { getAccessToken } from "@spotify-to-plex/shared-utils/spotify/getAccessToken";
import { refreshAccessTokens } from "@spotify-to-plex/shared-utils/spotify/refreshAccessTokens";
import { getStorageDir } from "@spotify-to-plex/shared-utils/utils/getStorageDir";
import { SavedItem } from "@spotify-to-plex/shared-types/spotify/SavedItem";
import { SpotifyCredentials } from "@spotify-to-plex/shared-types/spotify/SpotifyCredentials";
import { SpotifyUser } from "@spotify-to-plex/shared-types/spotify/SpotifyUser";
import { SpotifyApi } from "@spotify/web-api-ts-sdk";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { savedItemsHelpers } from "../helpers/savedItemsHelpers";
import { forgetSyncType } from "../utils/forgetSyncType";
import { getNestedSyncLogsForType } from "../utils/getNestedSyncLogsForType";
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

/** Adds the playlists and albums that the account played lately. Gives the reason when some could not be read; throws when the account could not. */
async function addRecentlyPlayed({ id, label }: SpotifyUser, savedItems: ReturnType<typeof savedItemsHelpers>) {
    const accessToken = await getAccessToken(id);
    if (!accessToken)
        throw new Error('Spotify could not be reached, or it no longer accepts this account. If this stays, connect the account again on the Sources page.');

    const api = SpotifyApi.withAccessToken(`${process.env.SPOTIFY_API_CLIENT_ID}`, accessToken);
    const { items } = await api.player.getRecentlyPlayedTracks(49);
    // A track played from an artist page or the liked songs has another context, one from a search none
    const uris = new Set(items.flatMap(({ context }) => context && /^spotify:(?:album|playlist):/.test(context.uri) ? [context.uri] : []));
    const unread: string[] = [];

    for (const uri of uris) {
        if (savedItems.items.some(item => item.uri === uri))
            continue;

        try {
            const data = await loadSpotifyData(uri, id, true);
            if (!data)
                throw new Error('Spotify gave no data.');

            savedItems.add({ type: data.type as SavedItem['type'], uri, id: data.id, title: data.title, image: data.image, sync: true, sync_interval: '0', label, user: id, played: true });
        } catch (e: unknown) {
            const reason = e instanceof Error ? e.message : String(e);
            console.error(`Could not add ${uri}, played by ${id}: ${reason}`);
            unread.push(`${uri.replace(/^spotify:(album|playlist):/, 'https://open.spotify.com/$1/')}: ${reason}`);
        }
    }

    savedItems.save();

    return unread.length === 0 ? undefined : `${unread.length} of the playlists and albums played could not be added. ${unread[0]}`;
}

async function runUsers() {
    const credentialsPath = join(getStorageDir(), 'spotify.json')
    // Not a failure: a throw here stops "Sync All" before the syncs that need no Spotify user
    if (!hasConnectedUser(credentialsPath)) {
        console.log('No Spotify user is connected; nothing to sync for users')
        // The top bar would go on naming the error of an account that was removed since
        forgetSyncType('users');

        return;
    }

    // Start sync type logging
    startSyncType('users');
    clearSyncTypeLogs('users');

    try {

        await refreshAccessTokens()
        const credentials: SpotifyCredentials[] = JSON.parse(readFileSync(credentialsPath, 'utf8'))

        const savedItems = savedItemsHelpers()
        const { putLog, logError, logComplete } = getNestedSyncLogsForType('users');
        const failed: string[] = [];

        for (let i = 0; i < credentials.length; i++) {
            updateSyncTypeProgress('users', i + 1, credentials.length);

            const user = credentials[i]?.user;
            // Never unasked: one track played from a shared link is enough to add its playlist
            if (!user || !addsRecentlyPlayed(user))
                continue;

            const log = putLog(user.id, user.name);
            try {
                const unread = await addRecentlyPlayed(user, savedItems);
                if (unread)
                    logError(log, unread);
                else
                    logComplete(log);
            } catch (e: unknown) {
                const reason = e instanceof Error ? e.message : String(e);
                console.error(`Could not sync the Spotify account ${user.name}: ${reason}`);
                logError(log, reason);
                failed.push(`${user.name}: ${reason}`);
            }
        }

        // No throw: that would stop "Sync all" before the syncs that need no Spotify account
        if (failed.length > 0)
            errorSyncType('users', failed.join(' '));
        else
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
            console.error(`Sync failed: ${describeHttpError(e)}`)
        })
}

// Only run if this file is executed directly, not when imported
// eslint-disable-next-line unicorn/prefer-module
if (require.main === module) {
    run();
}