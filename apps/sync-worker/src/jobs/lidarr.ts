import { describeHttpError } from '@spotify-to-plex/http-client/describeHttpError';
import { getLidarrSettings } from "@spotify-to-plex/plex-config/functions/getLidarrSettings";
import { getStorageDir } from "@spotify-to-plex/shared-utils/utils/getStorageDir";
import { LidarrAlbumData } from "@spotify-to-plex/shared-types/lidarr/LidarrAlbumData";
import { LidarrSyncLog } from "@spotify-to-plex/shared-types/lidarr/LidarrSyncLog";
import { existsSync, readFileSync } from "node:fs";
import { writeJsonFileAtomic } from "@spotify-to-plex/shared-utils/utils/writeJsonFileAtomic";
import { basename, join } from "node:path";
import { getNestedSyncLogsForType } from "../utils/getNestedSyncLogsForType";
import { startSyncType } from "../utils/startSyncType";
import { clearSyncTypeLogs } from "../utils/clearSyncTypeLogs";
import { completeSyncType } from "../utils/completeSyncType";
import { errorSyncType } from "../utils/errorSyncType";
import { updateSyncTypeProgress } from "../utils/updateSyncTypeProgress";
import { getMusicBrainzIds } from "@spotify-to-plex/shared-utils/lidarr/getMusicBrainzIds";
import { musicBrainzDownForMs } from "@spotify-to-plex/shared-utils/lidarr/utils/musicBrainzGet";
import { lookupLidarrAlbum } from "@spotify-to-plex/shared-utils/lidarr/lookupLidarrAlbum";
import { listedUnmapped, pruneUnmapped, readUnmappedAlbums, recordAwaitingLidarr, recordUnmapped, updateUnmappedAlbums } from "@spotify-to-plex/shared-utils/lidarr/unmappedAlbums";
import { runExclusive } from "@spotify-to-plex/shared-utils/utils/syncLock";
import { mergeAlbums } from "../utils/missingLists";
import { sendToLidarr, type ResolvedAlbum } from "./sendToLidarr";

// Outage waits per run, never reset: an album answered from the cache says nothing about MusicBrainz
const MAX_OUTAGE_WAITS_PER_RUN = 5;

/** A run's MusicBrainz lookup: an album that meets an outage waits it out and asks once more, up to the run's cap. */
function musicBrainzLookup() {
    let waits = 0;

    return async (album: LidarrAlbumData, recheckMiss: boolean) => {
        const lookUp = () => getMusicBrainzIds(album.spotify_album_id, album.artist_name, album.album_name, { recheckMiss, otherReleaseId: album.musicbrainz_release_id });
        const ids = await lookUp();
        // A search refused outright (403) is "unavailable" too, with no outage to wait out
        const wait = musicBrainzDownForMs();
        if (ids.status !== 'unavailable' || wait === 0 || waits >= MAX_OUTAGE_WAITS_PER_RUN)
            return ids;

        waits++;
        console.log(`MusicBrainz unavailable, asking again in ${Math.ceil(wait / 1000)}s: ${album.artist_name} - ${album.album_name}`);
        await new Promise(resolve => {
            setTimeout(resolve, wait);
        });

        return lookUp();
    };
}

export async function syncLidarr() {
    // A second start while a run is going - two clicks, or by hand during the scheduled run - ends at once
    return runExclusive('lidarr', () => runLidarr());
}

async function runLidarr() {
    console.log('Starting Lidarr sync...');

    // Check Lidarr settings
    const settings = await getLidarrSettings();
    if (!settings.enabled)
        return;

    // Start sync type logging
    startSyncType('lidarr');
    clearSyncTypeLogs('lidarr');

    try {

        // Each early return settles the status, or the overview shows "running" until the next run
        if (!settings.url) {
            errorSyncType('lidarr', 'Lidarr URL not configured');

            return;
        }

        const apiKey = process.env.LIDARR_API_KEY?.trim();
        if (!apiKey) {
            errorSyncType('lidarr', 'LIDARR_API_KEY not set');

            return;
        }

        // Read albums and tracks to sync from both files
        const albumsPath = join(getStorageDir(), 'missing_albums_lidarr.json');
        const tracksPath = join(getStorageDir(), 'missing_tracks_lidarr.json');

        // An unreadable list is lost work: the run still sends the other list, then reports an error
        const unreadable: string[] = [];
        // An entry the merge cannot key ("[null]", no names) would throw there and stop the other list too
        const isAlbum = (entry: unknown): entry is LidarrAlbumData => typeof entry === 'object' && entry !== null
            && typeof (entry as LidarrAlbumData).artist_name === 'string' && typeof (entry as LidarrAlbumData).album_name === 'string';
        const readAlbumList = (path: string): LidarrAlbumData[] => {
            if (!existsSync(path))
                return [];

            try {
                const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
                if (!Array.isArray(parsed) || !parsed.every(isAlbum))
                    throw new TypeError('not a list of albums');

                return parsed;
            } catch (e) {
                console.error(`Error reading ${basename(path)}:`, e);
                unreadable.push(basename(path));

                return [];
            }
        };
        const settle = () => {
            if (unreadable.length > 0)
                errorSyncType('lidarr', `Could not read ${unreadable.join(' and ')}`);
            else
                completeSyncType('lidarr');
        };

        const albums = mergeAlbums([...readAlbumList(albumsPath), ...readAlbumList(tracksPath)]);

        if (albums.length === 0) {
            // Nothing is missing, so nothing is waiting on MusicBrainz either - unless a list
            // could not be read, when what it held is unknown and the stored list stands
            if (unreadable.length === 0)
                updateUnmappedAlbums(list => pruneUnmapped(list, []));

            settle();

            return;
        }

        // Initialize logs
        const { putLog, logComplete } = getNestedSyncLogsForType('lidarr');
        const syncLog = putLog('lidarr-sync', 'Lidarr Sync');

        // Starts empty: a run with work to do replaces the previous run's log, one with none leaves it
        const lidarrLogsPath = join(getStorageDir(), 'lidarr_sync_log.json');
        const lidarrLogs: Record<string, LidarrSyncLog> = {};

        // Process each album
        const toSend: ResolvedAlbum[] = [];
        const lookUpMusicBrainz = musicBrainzLookup();

        for (let i = 0; i < albums.length; i++) {
            const album = albums[i];
            if (!album)
                continue;

            // Update progress
            updateSyncTypeProgress('lidarr', i + 1, albums.length);

            const logId = `${Date.now()}-${i}`;

            const albumLog: LidarrSyncLog = {
                id: logId,
                artist_name: album.artist_name,
                album_name: album.album_name,
                spotify_album_id: album.spotify_album_id,
                start: Date.now(),
                status: 'error',
            };

            try {

                // VALIDATION: Skip albums with unknown album_id
                if (album.spotify_album_id === 'unknown') {
                    albumLog.status = 'error';
                    albumLog.error = 'Album ID is unknown (likely from simplified mode or incomplete data)';
                    albumLog.end = Date.now();
                    lidarrLogs[logId] = albumLog;
                    console.log(`⚠️  Skipping album (unknown ID): ${album.artist_name} - ${album.album_name}`);
                    continue;
                }

                // VALIDATION: Ensure spotify_album_id exists
                if (!album.spotify_album_id) {
                    albumLog.status = 'error';
                    albumLog.error = 'Missing spotify_album_id';
                    albumLog.end = Date.now();
                    lidarrLogs[logId] = albumLog;
                    continue;
                }

                // STEP 1: Get MusicBrainz IDs (with fallback using artist/album names)
                // An album on the list may have been imported since its miss was cached; a dismissed one keeps the cache.
                // The web pages write this list too, so each change below re-reads it rather than keeping a copy
                const listed = listedUnmapped(readUnmappedAlbums(), album.spotify_album_id);
                const recheckMiss = !!listed && !listed.dismissed;
                const musicBrainzIds = await lookUpMusicBrainz(album, recheckMiss);

                if (musicBrainzIds.status !== 'found') {
                    // An unreachable MusicBrainz is this run's problem, not a
                    // verdict on the album - logging it as not_found reads as
                    // "this album does not exist", and it is retried next sync
                    const unavailable = musicBrainzIds.status === 'unavailable';
                    updateUnmappedAlbums(list => (unavailable ? list : recordUnmapped(list, album)));

                    albumLog.status = unavailable ? 'error' : 'not_found';
                    albumLog.error = unavailable ? 'MusicBrainz unavailable, retrying next sync' : 'No MusicBrainz entry found';
                    albumLog.end = Date.now();
                    lidarrLogs[logId] = albumLog;
                    continue;
                }

                const { releaseGroupId, artistId, releaseId, releaseRequired } = musicBrainzIds;
                albumLog.musicbrainz_album_id = releaseGroupId;
                albumLog.musicbrainz_artist_id = artistId;

                // STEP 2: Lookup album in Lidarr using MusicBrainz ID
                const lidarrAlbum = await lookupLidarrAlbum(releaseGroupId, settings.url, apiKey);

                if (!lidarrAlbum?.artist) {
                    // In MusicBrainz but not yet on Lidarr's metadata server, which lags a new entry by 2-3 hours
                    updateUnmappedAlbums(list => recordAwaitingLidarr(list, album));
                    albumLog.status = 'not_found';
                    albumLog.error = 'Album not found in Lidarr database';
                    albumLog.end = Date.now();
                    lidarrLogs[logId] = albumLog;
                    continue;
                }

                toSend.push({ album, albumLog, lidarrAlbum, release: { releaseId, releaseRequired } });

            } catch (error: unknown) {
                albumLog.status = 'error';
                albumLog.error = error instanceof Error ? error.message : 'Unknown error';
                albumLog.end = Date.now();
                lidarrLogs[logId] = albumLog;
            }

            await new Promise(resolve => {
                setTimeout(resolve, 1000); // Increased from 500ms to 1000ms for MusicBrainz rate limit
            });
        }

        // STEP 3 once all are looked up: a new artist's first add must name every album of it this run sends
        for (const albumLog of await sendToLidarr(toSend, settings, apiKey))
            lidarrLogs[albumLog.id] = albumLog;

        // Save Lidarr logs
        writeJsonFileAtomic(lidarrLogsPath, lidarrLogs, 2);

        // An album dropped from every missing list is no longer wanted; with a list unreadable, keep them all
        if (unreadable.length === 0)
            updateUnmappedAlbums(list => pruneUnmapped(list, albums.map(album => album.spotify_album_id)));

        // Complete sync log
        logComplete(syncLog);

        const count = (status: LidarrSyncLog['status']) => Object.values(lidarrLogs).filter(log => log.status === status).length;
        console.log(`Lidarr sync complete: ${count('success')} success, ${count('not_found')} not found, ${count('error')} errors`);

        settle();
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : 'Unknown error';
        errorSyncType('lidarr', message);
        throw e;
    }
}

function run() {
    syncLidarr()
        .then(() => {
            console.log('Lidarr sync completed');
        })
        .catch((e: unknown) => {
            console.error(`Lidarr sync failed: ${describeHttpError(e)}`);
        });
}

// Only run if this file is executed directly, not when imported
// eslint-disable-next-line unicorn/prefer-module
if (require.main === module) {
    run();
}
