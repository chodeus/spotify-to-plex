import axios from 'axios';
import type { LidarrAddAlbumRequest } from '@spotify-to-plex/shared-types/lidarr/LidarrAddAlbumRequest';
import type { UnmappedListing } from '@spotify-to-plex/shared-types/lidarr/UnmappedListing';
import type { LidarrLookupResult } from '@spotify-to-plex/shared-types/musicbrainz/LidarrLookupResult';
import type { MusicBrainzLookup } from '@spotify-to-plex/shared-types/musicbrainz/MusicBrainzLookup';
import { LIDARR_TIMEOUT_MS } from './utils/lidarrTimeout';
import { withRetry } from './utils/withRetry';
import { getLidarrAlbum } from './getLidarrAlbum';
import { monitorAndSearchAlbum, RELEASE_NOT_LISTED_MESSAGE } from './monitorAndSearchAlbum';
import { getReleaseStatus, getReleasesWithoutStatus } from '../musicbrainz/getReleasesWithoutStatus';

const RELEASE_WAIT_MS = 90_000;
const RELEASE_POLL_MS = 3000;

export type LidarrAddSettings = {
    url: string;
    root_folder_path: string;
    quality_profile_id: number;
    metadata_profile_id: number;
    /** Pin Spotify's release (see LidarrSettings); off unless set. */
    pin_spotify_release?: boolean;
};

export type AddOrMonitorOutcome = {
    // failed: Lidarr refused the add; not_found: its metadata has nothing to add; added and existing both go on to monitor and search
    result: 'added' | 'existing' | 'failed' | 'not_found';
    ok: boolean;
    message?: string;
    /** The "Not in MusicBrainz" row for an album Lidarr cannot take; absent once it has, or when this run could not tell. */
    listing?: UnmappedListing;
    /** Lidarr's album does not list the required release: MusicBrainz may have moved it to another group since it was cached. */
    releaseNotListed?: true;
};

/** The release getMusicBrainzIds found for the album, if any. */
export type FoundRelease = Pick<Extract<MusicBrainzLookup, { status: 'found' }>, 'releaseId' | 'releaseRequired'>;

type AddResult = { result: 'added' | 'existing' } | { result: 'failed'; message: string } | { result: 'not_found'; message: string; listing?: UnmappedListing };

export const NO_RELEASES_MESSAGE = "Lidarr's metadata has no releases for this album yet";
export const NO_RELEASE_STATUS_MESSAGE = "MusicBrainz's releases of this album have no status, which Lidarr's metadata skips - set it (usually Official) on each release";

/** Send one album: the three steps below, in order. */
export async function addOrMonitorAlbum(lidarrAlbum: LidarrLookupResult, found: FoundRelease, settings: LidarrAddSettings, apiKey: string): Promise<AddOrMonitorOutcome> {
    const added = await addToLidarr(lidarrAlbum, found, settings, apiKey);
    if (!added.ok)
        return added;

    await waitForReleases([lidarrAlbum], settings, apiKey);

    return pinAndSearch(lidarrAlbum, found, settings, apiKey, added.result);
}

/**
 * Add the album to Lidarr, or take the one it already has. Only an ok outcome goes on to waitForReleases and pinAndSearch.
 * artistAlbums: every release group of this artist being sent, which a new artist's add keeps monitored.
 */
export async function addToLidarr(lidarrAlbum: LidarrLookupResult, found: FoundRelease, settings: LidarrAddSettings, apiKey: string, artistAlbums: string[] = []): Promise<AddOrMonitorOutcome> {
    // Lidarr cannot select a release it does not list, and searched with any release allowed, the album would get the original
    if (found.releaseRequired && found.releaseId && lidarrAlbum.releases.length > 0 && !lidarrAlbum.releases.some(release => release.foreignReleaseId === found.releaseId))
        return { result: 'not_found', ok: false, message: RELEASE_NOT_LISTED_MESSAGE, releaseNotListed: true, ...await notListedListing(found.releaseId) };

    // Lidarr answers the lookup of an album it has from its library, with that album's id
    const added: AddResult = lidarrAlbum.id ? { result: 'existing' } : await addAlbum(lidarrAlbum, settings, apiKey, artistAlbums, !!found.releaseRequired);
    // An album with no releases does not list the required one either: MusicBrainz may have moved it
    if (added.result === 'not_found' && found.releaseRequired)
        return { ...added, ok: false, releaseNotListed: true };

    return { ...added, ok: added.result === 'added' || added.result === 'existing' };
}

/** Pin Spotify's release when known and pinning is on or no other release will do, then monitor the album and search. */
export async function pinAndSearch(lidarrAlbum: LidarrLookupResult, found: FoundRelease, settings: LidarrAddSettings, apiKey: string, result: AddOrMonitorOutcome['result']): Promise<AddOrMonitorOutcome> {
    // Off by default: the download comes from slskd, Deezer or Tidal, not Spotify, and a pin to
    // Spotify's edition makes Lidarr refuse the same album in another edition
    const release = found.releaseId ? { id: found.releaseId, pin: !!settings.pin_spotify_release, required: !!found.releaseRequired } : undefined;

    // Its own read decides the pin and says what happened, even if the wait gave up just before Lidarr finished
    const outcome = await monitorAndSearchAlbum(lidarrAlbum.foreignAlbumId, settings.url, apiKey, release);

    return { result, ok: outcome.success, message: outcome.message, ...await refusedListing(outcome, lidarrAlbum.foreignAlbumId, found.releaseId) };
}

/** The row a refused search gets; a release Lidarr does not list also has its cached mapping rechecked. */
async function refusedListing(refusal: { releaseNotListed?: true; heldRelease?: string }, releaseGroupId: string, releaseId: string | undefined) {
    if (refusal.releaseNotListed && releaseId)
        return { releaseNotListed: true as const, ...await notListedListing(releaseId) };

    if (refusal.heldRelease)
        return { listing: { stage: 'shared_album' as const, held_release: refusal.heldRelease, musicbrainz_release_group_id: releaseGroupId } };

    return {};
}

/** A release with no status in MusicBrainz never reaches Lidarr's metadata; one with a status may still. Unknown: no row. */
async function notListedListing(releaseId: string): Promise<{ listing?: UnmappedListing }> {
    const status = await getReleaseStatus(releaseId);
    if (status === undefined)
        return {};

    return { listing: status === null ? { stage: 'release_status', releases_without_status: [releaseId] } : { stage: 'lidarr' } };
}

async function addAlbum(lidarrAlbum: LidarrLookupResult, settings: LidarrAddSettings, apiKey: string, artistAlbums: string[], required: boolean): Promise<AddResult> {
    // Lidarr would add it as an empty album that no search can fill. Usually its metadata server has not
    // caught up yet; but it also leaves out releases with no status, and then waiting changes nothing
    if (lidarrAlbum.releases.length === 0) {
        const releasesWithoutStatus = await getReleasesWithoutStatus(lidarrAlbum.foreignAlbumId);
        if (releasesWithoutStatus?.length)
            return { result: 'not_found', message: NO_RELEASE_STATUS_MESSAGE, listing: { stage: 'release_status', releases_without_status: releasesWithoutStatus } };

        // MusicBrainz could not say: no row, so one already listed stays as it was
        return { result: 'not_found', message: NO_RELEASES_MESSAGE, ...(releasesWithoutStatus ? { listing: { stage: 'lidarr' as const } } : {}) };
    }

    const baseUrl = settings.url.endsWith('/') ? settings.url.slice(0, -1) : settings.url;

    try {
        // A retry after an add that timed out but went through meets the "already added" answer below
        await withRetry(() => axios.post(`${baseUrl}/api/v1/album`, addRequest(lidarrAlbum, settings, artistAlbums, required), {
            headers: { 'X-Api-Key': apiKey, 'Content-Type': 'application/json' },
            timeout: LIDARR_TIMEOUT_MS
        }));

        return { result: 'added' };
    } catch (error: any) {
        if (error.response?.data?.[0]?.errorCode === 'AlbumExistsValidator')
            return { result: 'existing' };

        // Lidarr answers any failed database constraint with 409, so only the album being there means another add won
        if (error.response?.status === 409 && await getLidarrAlbum(lidarrAlbum.foreignAlbumId, settings.url, apiKey).catch(() => null))
            return { result: 'existing' };

        return { result: 'failed', message: lidarrErrorMessage(error) };
    }
}

/**
 * Wait until Lidarr has loaded the releases of the albums just added; gives up once none has loaded for RELEASE_WAIT_MS.
 * Fresh albums, "already added" ones the lookup missed included, get releases only after Lidarr's post-add refresh.
 */
export async function waitForReleases(lidarrAlbums: LidarrLookupResult[], settings: LidarrAddSettings, apiKey: string) {
    const waiting = new Set(lidarrAlbums.filter(({ id }) => !id).map(({ foreignAlbumId }) => foreignAlbumId));
    let deadline = Date.now() + RELEASE_WAIT_MS;

    while (waiting.size > 0) {
        for (const foreignAlbumId of waiting) {
            // A failed read is monitorAndSearchAlbum's to report
            const album = await getLidarrAlbum(foreignAlbumId, settings.url, apiKey).catch(() => null);
            if (album?.releases?.length && album.statistics) {
                waiting.delete(foreignAlbumId);
                deadline = Date.now() + RELEASE_WAIT_MS;
            } else if (Date.now() >= deadline)
                return;
        }

        if (waiting.size > 0)
            await new Promise(resolve => { setTimeout(resolve, RELEASE_POLL_MS) });
    }
}

/** How a new artist's first scan sets monitoring: keeps the run's albums of the artist, or for a required release changes nothing. */
function firstScanMonitoring(foreignAlbumId: string, artistAlbums: string[], required: boolean) {
    // Its pin monitors that album: before it, with any release allowed, it could take the original. With no album
    // named, "unknown" leaves each as added, where "all" would monitor the whole discography
    if (required)
        return { monitor: "unknown", albumsToMonitor: [] };

    return { monitor: "all", albumsToMonitor: [...new Set([foreignAlbumId, ...artistAlbums])] };
}

function addRequest(lidarrAlbum: LidarrLookupResult, settings: LidarrAddSettings, artistAlbums: string[], required: boolean): LidarrAddAlbumRequest {
    return {
        foreignAlbumId: lidarrAlbum.foreignAlbumId,
        title: lidarrAlbum.title,
        artistId: 0,
        profileId: settings.quality_profile_id,
        qualityProfileId: settings.quality_profile_id,
        metadataProfileId: settings.metadata_profile_id,
        monitored: !required,
        anyReleaseOk: true,
        rootFolderPath: settings.root_folder_path,
        // Lidarr keeps the sent list when its metadata has no cover, and refuses a missing one
        images: [],
        addOptions: {
            // monitorAndSearchAlbum searches once the release is pinned; Lidarr's own search would run before it
            searchForNewAlbum: false,
        },
        artist: {
            foreignArtistId: lidarrAlbum.artist.foreignArtistId,
            artistName: lidarrAlbum.artist.artistName,
            qualityProfileId: settings.quality_profile_id,
            metadataProfileId: settings.metadata_profile_id,
            rootFolderPath: settings.root_folder_path,
            monitored: true,
            // Unset means All: every album a later refresh finds would come in monitored
            monitorNewItems: "none",
            // As Lidarr's import lists do: its first scan keeps only albumsToMonitor monitored, and only this first
            // add's list counts, so it names the run's other albums of the artist too; "all" keeps the artist monitored for RSS
            addOptions: {
                ...firstScanMonitoring(lidarrAlbum.foreignAlbumId, artistAlbums, required),
                monitored: true,
                searchForMissingAlbums: false,
            },
        },
    };
}

// Lidarr answers a refused add with a list of validation errors
function lidarrErrorMessage(error: any): string {
    const data = error.response?.data;
    if (Array.isArray(data) && data.length > 0) {
        const [first] = data;

        return first.errorMessage || first.message || JSON.stringify(first);
    }

    return data?.message || error.message || 'Failed to send album';
}
