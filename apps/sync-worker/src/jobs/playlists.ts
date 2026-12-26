import { describeHttpError } from '@spotify-to-plex/http-client/describeHttpError';
import { SearchResponse } from "@spotify-to-plex/plex-music-search/types/SearchResponse";
import { getMusicSearchConfig } from "@spotify-to-plex/music-search/functions/getMusicSearchConfig";
import { matchPlaylistTracks } from "./matchPlaylistTracks";
import { getSavedPlaylists } from "../utils/getSavedPlaylists";
import { getNestedSyncLogsForType } from "../utils/getNestedSyncLogsForType";
import { startSyncType } from "../utils/startSyncType";
import { clearSyncTypeLogs } from "../utils/clearSyncTypeLogs";
import { completeSyncType } from "../utils/completeSyncType";
import { hasNothingEnrolled } from "../utils/hasNothingEnrolled";
import { errorSyncType } from "../utils/errorSyncType";
import { updateSyncTypeProgress } from "../utils/updateSyncTypeProgress";
import { loadSpotifyData } from "../utils/loadSpotifyData";
import { loadExternalPlaylist } from "@spotify-to-plex/shared-utils/sources/loadExternalPlaylist";
import { putPlexPlaylist } from "../utils/putPlexTracks";
import { putPlexCollection } from "../utils/putPlexCollection";
import { plexItemsFor } from "../utils/plexItemsFor";
import { plexTargetOf } from "@spotify-to-plex/shared-types/spotify/PlexTargets";
import { plexSettingsForUser, withPlexConnection } from "@spotify-to-plex/plex-helpers/utils/plexSettingsFor";
import { claimItemPlaylist } from "@spotify-to-plex/plex-helpers/playlist/claimItemPlaylist";
import { getSettings } from "@spotify-to-plex/plex-config/functions/getSettings";
import { findMissingTracks } from "../utils/findMissingTracks";
import { emptyMissingLists, missingListsFor, underLastAlbum, writeMissingLists } from "../utils/missingLists";
import { PLAYLISTS_STATE_FILE, clearSyncState, openSyncState } from "../utils/syncState";
import { runExclusive } from "@spotify-to-plex/shared-utils/utils/syncLock";
import { ensurePlexConnection } from "@spotify-to-plex/plex-helpers/utils/ensurePlexConnection";
import { withoutHandMatched } from "../utils/handMatches";



/** Syncs every enrolled playlist that is due; force syncs them all, whatever their interval. */
export async function syncPlaylists(force = process.argv.slice(2).includes("force")) {
    // A second start while a run is going - two clicks, or by hand during the scheduled run - ends at once
    return runExclusive('playlists', () => runPlaylists(force));
}

async function runPlaylists(force: boolean) {
    // Start sync type logging
    startSyncType('playlists');

    try {

        const { toSyncPlaylists } = getSavedPlaylists()
        // One that is not due keeps its last entry: an error stands until it syncs
        clearSyncTypeLogs('playlists', toSyncPlaylists.map(({ id }) => id));
        if (hasNothingEnrolled(toSyncPlaylists, 'playlists', 'playlists')) {
            // Same reason as the albums job: stale missing-track files would
            // keep feeding the Lidarr and slskd queues after the last playlist
            // was removed
            writeMissingLists('track', emptyMissingLists())
            clearSyncState(PLAYLISTS_STATE_FILE)

            return;
        }

        const { putLog, logError, logComplete } = getNestedSyncLogsForType('playlists')

        // A dead saved connection plex.tv no longer lists, after a new public IP say, is swapped for a listed direct one that works
        await ensurePlexConnection();
        const settings = await getSettings();
        if (!settings.uri || !settings.token)
            throw new Error("No plex connection found")


        const syncState = openSyncState(PLAYLISTS_STATE_FILE)
        const lastMissing = syncState.missingTrackIds()
        const lastLists = syncState.lastLists()

        for (let i = 0; i < toSyncPlaylists.length; i++) {
            const item = toSyncPlaylists[i];
            if (!item)
                continue;

            // Update progress
            updateSyncTypeProgress('playlists', i + 1, toSyncPlaylists.length);

            const { id, title, uri, user, sync_interval } = item;
            // Removed, or no longer kept in sync, since the run began: its Plex playlist may be another item's by now
            if (!getSavedPlaylists().toSyncPlaylists.some(playlist => playlist.id === id))
                continue;

            const plexTarget = plexTargetOf(item);
            let days = Number(sync_interval)
            if (isNaN(days))
                days = 0;

            // From the stored state: the log also holds failed syncs
            const nextSync = force ? undefined : syncState.notDueUntil(id, days)
            if (nextSync) {
                console.log(`Next sync on: ${nextSync.toString()}`)
                continue;
            }

            //////////////////////////////////
            // Load Plex playlist
            //////////////////////////////////
            const itemLog = putLog(id, title)

            try {

                //////////////////////////////////
                // Load Spotify Data
                //////////////////////////////////
                // Another source's playlist needs no Spotify credentials. Its loader throws on a failed read,
                // so only Spotify's can give no data below
                const external = await loadExternalPlaylist(uri)
                const data = external ?? await loadSpotifyData(uri, user)
                if (!data) {
                    logError(itemLog, `Spotify data could not be loaded`)
                    continue;
                }

                console.log(`---- Syncing ${data.title} ----`)
                // Saved with the entry's outcome below
                itemLog.first_tracks = external?.first_tracks
                // A blank saved title would leave the playlist or collection with no readable name in Plex
                const plexTitle = title?.trim() ? title : data.title

                //////////////////////////////////////
                // Load music search configuration
                //////////////////////////////////////
                const musicSearchConfig = await getMusicSearchConfig();
                if(!musicSearchConfig)
                    throw new Error(`Music search config not found`)

                const {searchApproaches} = musicSearchConfig;
                if(!searchApproaches || searchApproaches.length === 0)
                    throw new Error(`Search approaches not found`)

                const plexSearchConfig = {
                    uri: settings.uri,
                    token: settings.token,
                    musicSearchConfig,
                    searchApproaches
                };

                const { result, standIns, searched } = await matchPlaylistTracks(plexSearchConfig, data.tracks)
                const items = plexItemsFor(result, standIns)

                ////////////
                // Put plex playlist
                ////////////
                // As the Spotify user's Plex Home user when one is set: playlists are per Plex account
                if (plexTarget !== 'collection') {
                    await withPlexConnection(() => plexSettingsForUser(user), async plexConnection => {
                        // Read again on a retry: the first run may have stored the playlist it created
                        const plexPlaylist = await claimItemPlaylist(plexConnection, id)
                        await putPlexPlaylist(plexConnection, id, plexPlaylist, items, plexTitle, data.image)
                    })
                }

                ////////////
                // Handle missing tracks
                ////////////
                // A search Plex never answered says nothing about the library: that track keeps its last
                // status, and the lists are still rewritten for every other track
                const unsearched = result.filter((track: SearchResponse) => track.failed && track.result.length == 0)
                if (unsearched.length > 0)
                    console.log(`Plex or MusicBrainz did not answer for ${unsearched.length} tracks; they keep their status from the last sync`)

                const missingTracks = findMissingTracks(searched, result, lastMissing, standIns).map(track => underLastAlbum(track, lastLists))
                if (missingTracks.length > 0)
                    console.log(`Missing ${missingTracks.length} tracks`)

                // As the server owner, whatever the Plex Home user: a collection belongs to the library, not to one user.
                // Before the record, so a failed collection is not recorded as a sync, like a failed playlist
                if (plexTarget !== 'playlist')
                    await putPlexCollection(await plexSettingsForUser(), id, items.map(({ key }) => key), plexTitle, data.image)

                syncState.record(id, await missingListsFor(missingTracks), external?.first_tracks)

                /////////////////////////////
                // Store logs
                /////////////////////////////
                logComplete(itemLog)

            } catch (e) {
                const message = e instanceof Error ? e.message : 'Unknown error';
                logError(itemLog, message)
            }

        }

        // Built from every enrolled playlist's last sync, so one skipped or failed this run keeps its
        // missing tracks; until any playlist has synced, the last lists stand
        const lists = syncState.settle(toSyncPlaylists, withoutHandMatched('track'))
        if (lists)
            writeMissingLists('track', lists)

        // Mark sync as complete
        completeSyncType('playlists');
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : 'Unknown error';
        errorSyncType('playlists', message);
        throw e;
    }
}



function run() {
    console.log(`Start syncing items`)
    syncPlaylists()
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