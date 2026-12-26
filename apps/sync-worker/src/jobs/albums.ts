import { describeHttpError } from '@spotify-to-plex/http-client/describeHttpError';
import { SearchResponse } from "@spotify-to-plex/plex-music-search/types/SearchResponse";
import { getMusicSearchConfig } from "@spotify-to-plex/music-search/functions/getMusicSearchConfig";
import { matchAlbumTracks } from "./matchAlbumTracks";
import { getSavedAlbums } from "../utils/getSavedAlbums";
import { getNestedSyncLogsForType } from "../utils/getNestedSyncLogsForType";
import { startSyncType } from "../utils/startSyncType";
import { clearSyncTypeLogs } from "../utils/clearSyncTypeLogs";
import { completeSyncType } from "../utils/completeSyncType";
import { hasNothingEnrolled } from "../utils/hasNothingEnrolled";
import { errorSyncType } from "../utils/errorSyncType";
import { updateSyncTypeProgress } from "../utils/updateSyncTypeProgress";
import { loadSpotifyData } from "../utils/loadSpotifyData";
import { getSettings } from "@spotify-to-plex/plex-config/functions/getSettings";
import { emptyMissingLists, missingAlbumListsFor, writeMissingLists } from "../utils/missingLists";
import { ALBUMS_STATE_FILE, clearSyncState, openSyncState } from "../utils/syncState";
import { RateLimitExceededError } from "@spotify-to-plex/shared-utils/spotify/RateLimitExceededError";
import { runExclusive } from "@spotify-to-plex/shared-utils/utils/syncLock";
import { ensurePlexConnection } from "@spotify-to-plex/plex-helpers/utils/ensurePlexConnection";
import { withoutHandMatched } from "../utils/handMatches";


/** Syncs every enrolled album that is due; force syncs them all, whatever their interval. */
export async function syncAlbums(force = process.argv.slice(2).includes("force")) {
    // A second start while a run is going - two clicks, or by hand during the scheduled run - ends at once
    return runExclusive('albums', () => runAlbums(force));
}

/** Loads one album after the other. After one that Spotify limits, the next asks once: waiting for each would hold up the whole sync. */
function albumLoader() {
    let limited = false;

    return (uri: string, user?: string) => loadSpotifyData(uri, user, false, !limited).then(data => {
        limited = false;

        return data;
    }, (error: unknown) => {
        limited = error instanceof RateLimitExceededError;
        throw error;
    });
}

async function runAlbums(force: boolean) {
    // Start sync type logging
    startSyncType('albums');

    try {

        const { toSyncAlbums } = getSavedAlbums()
        // One that is not due keeps its last entry: an error stands until it syncs
        clearSyncTypeLogs('albums', toSyncAlbums.map(({ id }) => id));
        if (hasNothingEnrolled(toSyncAlbums, 'albums', 'albums')) {
            // Nothing enrolled means nothing missing. Clear this job's own
            // outputs, or a deleted album sits in the Lidarr queue forever -
            // the Lidarr and SLSKD jobs merge these files with the playlist ones every run.
            writeMissingLists('album', emptyMissingLists())
            clearSyncState(ALBUMS_STATE_FILE)

            return;
        }

        const { putLog, logError, logComplete } = getNestedSyncLogsForType('albums')

        // A dead saved connection plex.tv no longer lists, after a new public IP say, is swapped for a listed direct one that works
        await ensurePlexConnection();
        const settings = await getSettings();
        if (!settings.uri || !settings.token)
            throw new Error("No plex connection found")

        const syncState = openSyncState(ALBUMS_STATE_FILE)
        const loadAlbum = albumLoader()

        for (let i = 0; i < toSyncAlbums.length; i++) {
            const item = toSyncAlbums[i];
            if (!item)
                continue;

            // Update progress
            updateSyncTypeProgress('albums', i + 1, toSyncAlbums.length);

            const { id, title, uri, user, sync_interval } = item;
            let days = Number(sync_interval)
            if (isNaN(days))
                days = 0;

            // From the stored state: the log also holds failed syncs
            const nextSync = force ? undefined : syncState.notDueUntil(id, days)
            if (nextSync) {
                console.log(`Next sync on: ${nextSync.toDateString()}`)
                continue;
            }

            //////////////////////////////////
            // Load Plex playlist
            //////////////////////////////////
            const itemLog = putLog(id, title)

            //////////////////////////////////
            // Load Spotify Data
            //////////////////////////////////
            let reason = `Spotify data could not be loaded`
            const data = await loadAlbum(uri, user).catch((e: unknown) => {
                reason = e instanceof Error ? e.message : String(e)
            })
            if (!data) {
                logError(itemLog, reason)
                continue;
            }

            //////////////////////////////////////
            // Load music search configuration and search
            //////////////////////////////////////
            const musicSearchConfig = await getMusicSearchConfig();

            const { searchApproaches } = musicSearchConfig;
            if (!searchApproaches || searchApproaches.length === 0)
                throw new Error(`Search approaches not found`)

            const plexConfig = {
                uri: settings.uri,
                token: settings.token,
                musicSearchConfig,
                searchApproaches
            };
            const { result, add, unanswered } = await matchAlbumTracks(plexConfig, data.tracks);

            // Keep the last sync until Plex answers: an unanswered album would list every track missing, a hand pick or ISRC match lose its place
            if (unanswered) {
                logError(itemLog, `Plex did not answer for the album, a hand pick or an ISRC match; the album syncs next time`)
                continue;
            }

            const missingTracks = data.tracks.filter(item => {
                const { title: trackTitle, artists: trackArtists } = item;

                return result.some((track: SearchResponse) => track.title == trackTitle && trackArtists.indexOf(track.artist) > - 1 && track.result.length == 0)
            })
            const counts = { songs: data.tracks.length, found: result.filter(item => item.result.length > 0).length }
            if (!result.some((item: SearchResponse) => item.result.length == 0)) {
                syncState.record(id, emptyMissingLists(), counts)
                logComplete(itemLog, counts);

                // Store album id
                add(result, 'plex', { id: data.id })
                continue;
            }

            console.log(`Some tracks on the album seem to be missing ${data.tracks.length}/ ${missingTracks.length}: ${data.title}`)
            syncState.record(id, await missingAlbumListsFor(data.id, missingTracks), counts)

            /////////////////////////////
            // Store logs
            /////////////////////////////
            logComplete(itemLog, counts)
        }

        // Built from every enrolled album's last sync, so one skipped or failed this run stays on the
        // lists; until any album has synced, the last lists stand
        const lists = syncState.settle(toSyncAlbums, withoutHandMatched('album'))
        if (lists)
            writeMissingLists('album', lists)

        // Mark sync as complete
        completeSyncType('albums');
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : 'Unknown error';
        errorSyncType('albums', message);
        throw e;
    }
}


function run() {
    console.log(`Start syncing items`)
    syncAlbums()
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