import { describeHttpError } from '@spotify-to-plex/http-client/describeHttpError';
import { getLidarrSettings } from "@spotify-to-plex/plex-config/functions/getLidarrSettings";
import { getStorageDir } from "@spotify-to-plex/shared-utils/utils/getStorageDir";
import { LidarrAlbumData } from "@spotify-to-plex/shared-types/lidarr/LidarrAlbumData";
import { LidarrSyncLog } from "@spotify-to-plex/shared-types/lidarr/LidarrSyncLog";
import type { LidarrLookupResult } from "@spotify-to-plex/shared-types/musicbrainz/LidarrLookupResult";
import { existsSync, readFileSync } from "node:fs";
import { writeJsonFileAtomic } from "@spotify-to-plex/shared-utils/utils/writeJsonFileAtomic";
import { basename, join } from "node:path";
import { getNestedSyncLogsForType } from "../utils/getNestedSyncLogsForType";
import { startSyncType } from "../utils/startSyncType";
import { clearSyncTypeLogs } from "../utils/clearSyncTypeLogs";
import { completeSyncType } from "../utils/completeSyncType";
import { errorSyncType } from "../utils/errorSyncType";
import { updateSyncTypeProgress } from "../utils/updateSyncTypeProgress";
import { recheckMusicBrainzRelease, getMusicBrainzIds } from "@spotify-to-plex/shared-utils/lidarr/getMusicBrainzIds";
import { musicBrainzDownForMs } from "@spotify-to-plex/shared-utils/lidarr/utils/musicBrainzGet";
import { lookupLidarrAlbum } from "@spotify-to-plex/shared-utils/lidarr/lookupLidarrAlbum";
import { addOrMonitorAlbum, type FoundRelease } from "@spotify-to-plex/shared-utils/lidarr/addOrMonitorAlbum";
import { clearMissingFromMusicBrainz, clearUnmapped, listedUnmapped, pruneUnmapped, readUnmappedAlbums, recordAwaitingLidarr, recordListing, recordUnmapped, updateUnmappedAlbums } from "@spotify-to-plex/shared-utils/lidarr/unmappedAlbums";
import { runExclusive } from "@spotify-to-plex/shared-utils/utils/syncLock";
import { preferSpotifyIds } from "../utils/missingLists";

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

/** An album looked up in MusicBrainz and Lidarr, waiting for step 3. */
type ResolvedAlbum = { album: LidarrAlbumData; albumLog: LidarrSyncLog; logId: string; lidarrAlbum: LidarrLookupResult; release: FoundRelease };

/** The release groups sent per Lidarr artist, a required release's aside. */
function albumsByArtist(albums: ResolvedAlbum[]) {
    const byArtist = new Map<string, string[]>();
    // Its pin monitors a required release's group: named, the group would be monitored with any release before it
    const required = new Set(albums.filter(({ release }) => release.releaseRequired).map(({ lidarrAlbum }) => lidarrAlbum.foreignAlbumId));

    for (const { lidarrAlbum } of albums.filter(({ lidarrAlbum }) => !required.has(lidarrAlbum.foreignAlbumId)))
        byArtist.set(lidarrAlbum.artist.foreignArtistId, [...byArtist.get(lidarrAlbum.artist.foreignArtistId) ?? [], lidarrAlbum.foreignAlbumId]);

    return byArtist;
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

        // Merge both arrays and deduplicate
        const albumMap = new Map<string, LidarrAlbumData>();
        preferSpotifyIds([...readAlbumList(albumsPath), ...readAlbumList(tracksPath)]).forEach(album => {
            const key = `${album.artist_name}|${album.album_name}`;
            albumMap.set(key, album);
        });

        const albums = Array.from(albumMap.values());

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
        let successCount = 0;
        let errorCount = 0;
        let notFoundCount = 0;
        const toSend: ResolvedAlbum[] = [];
        const lookUpMusicBrainz = musicBrainzLookup();

        for (let i = 0; i < albums.length; i++) {
            const album = albums[i];
            if (!album)
                continue;

            // Update progress
            updateSyncTypeProgress('lidarr', i + 1, albums.length);

            const albumKey = `${album.artist_name}|${album.album_name}`;
            const logId = `${Date.now()}-${albumKey}`;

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
                    errorCount++;
                    lidarrLogs[logId] = albumLog;
                    console.log(`⚠️  Skipping album (unknown ID): ${album.artist_name} - ${album.album_name}`);
                    continue;
                }

                // VALIDATION: Ensure spotify_album_id exists
                if (!album.spotify_album_id) {
                    albumLog.status = 'error';
                    albumLog.error = 'Missing spotify_album_id';
                    albumLog.end = Date.now();
                    errorCount++;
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
                    errorCount += unavailable ? 1 : 0;
                    notFoundCount += unavailable ? 0 : 1;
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
                    notFoundCount++;
                    lidarrLogs[logId] = albumLog;
                    continue;
                }

                toSend.push({ album, albumLog, logId, lidarrAlbum, release: { releaseId, releaseRequired } });

            } catch (error: unknown) {
                albumLog.status = 'error';
                albumLog.error = error instanceof Error ? error.message : 'Unknown error';
                albumLog.end = Date.now();
                errorCount++;
                lidarrLogs[logId] = albumLog;
            }

            await new Promise(resolve => {
                setTimeout(resolve, 1000); // Increased from 500ms to 1000ms for MusicBrainz rate limit
            });
        }

        // STEP 3 once all are looked up: a new artist's first add must name every album of it this run sends
        const artistAlbums = albumsByArtist(toSend);
        // A release no other will do pins its album before another Spotify album of it is searched with any release
        toSend.sort((a, b) => Number(!!b.release.releaseRequired) - Number(!!a.release.releaseRequired));

        for (const [i, { album, albumLog, logId, lidarrAlbum, release }] of toSend.entries()) {
            updateSyncTypeProgress('lidarr', i + 1, toSend.length);

            try {
                // Add to Lidarr, or monitor the album it has, then search
                const outcome = await addOrMonitorAlbum(lidarrAlbum, release, settings, apiKey, artistAlbums.get(lidarrAlbum.artist.foreignArtistId));

                if (outcome.releaseNotListed)
                    await recheckMusicBrainzRelease(album.spotify_album_id);

                // Listed when Lidarr cannot take it, dropped once it has; a failure says nothing about Lidarr, only that MusicBrainz has it
                const { listing } = outcome;
                if (listing)
                    updateUnmappedAlbums(list => recordListing(list, album, listing));
                else if (outcome.ok)
                    updateUnmappedAlbums(list => clearUnmapped(list, album.spotify_album_id));
                else
                    updateUnmappedAlbums(list => clearMissingFromMusicBrainz(list, album.spotify_album_id));

                if (outcome.result === 'not_found') {
                    albumLog.status = 'not_found';
                    albumLog.error = outcome.message;
                    albumLog.end = Date.now();
                    notFoundCount++;
                    lidarrLogs[logId] = albumLog;
                    continue;
                }

                albumLog.status = outcome.ok ? 'success' : 'error';
                albumLog.error = outcome.message;
                albumLog.end = Date.now();
                successCount += outcome.ok ? 1 : 0;
                errorCount += outcome.ok ? 0 : 1;
                lidarrLogs[logId] = albumLog;

            } catch (error: unknown) {
                albumLog.status = 'error';
                albumLog.error = error instanceof Error ? error.message : 'Unknown error';
                albumLog.end = Date.now();
                errorCount++;
                lidarrLogs[logId] = albumLog;
            }
        }

        // Save Lidarr logs
        writeJsonFileAtomic(lidarrLogsPath, lidarrLogs, 2);

        // An album dropped from every missing list is no longer wanted; with a list unreadable, keep them all
        if (unreadable.length === 0)
            updateUnmappedAlbums(list => pruneUnmapped(list, albums.map(album => album.spotify_album_id)));

        // Complete sync log
        logComplete(syncLog);

        console.log(`Lidarr sync complete: ${successCount} success, ${notFoundCount} not found, ${errorCount} errors`);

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
