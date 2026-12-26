import axios from 'axios';
import { LIDARR_TIMEOUT_MS } from './utils/lidarrTimeout';
import { withRetry } from './utils/withRetry';
import { getLidarrAlbum, type LidarrAlbum } from './getLidarrAlbum';
import { isRefreshing } from './waitForRefreshes';
import { isOtherRecording } from '../music/isOtherRecording';

/** The release wanted of the album, whether Lidarr may import only that one, and whether no other release will do. */
export type SpotifyRelease = { id: string; pin: boolean; required?: boolean };

export const RELEASE_NOT_LISTED_MESSAGE = "The wanted release is a different recording, and Lidarr's metadata does not list it";
export const NOT_LOADED_MESSAGE = 'Lidarr has the album but is still loading it, so it was not searched. Try again in a few minutes';

type ReleaseChange = { change?: Partial<LidarrAlbum>; note?: string };
type Refusal = { message: string; notLoaded?: true; releaseNotListed?: true; heldRelease?: string };
type LidarrRelease = NonNullable<LidarrAlbum['releases']>[number];

const NOT_LOADED: Refusal = { message: NOT_LOADED_MESSAGE, notLoaded: true };

/**
 * Monitor an existing album in Lidarr and trigger a search to download it.
 * With a release, an album that has no files yet is pinned to it first, or freed from an earlier pin to it.
 * Lidarr holds one release per album, so an album pinned to another recording, or a required release that cannot be
 * pinned, is reported as a failure and not searched. So is one to pin while Lidarr loads or refreshes it.
 */
export async function monitorAndSearchAlbum(
    foreignAlbumId: string,
    lidarrUrl: string,
    apiKey: string,
    release?: SpotifyRelease
): Promise<{ success: boolean; message: string } & Omit<Refusal, 'message'>> {
    try {
        const baseUrl = lidarrUrl.endsWith('/') ? lidarrUrl.slice(0, -1) : lidarrUrl;

        // Get the existing album from Lidarr
        const existingAlbum = await getLidarrAlbum(foreignAlbumId, lidarrUrl, apiKey);

        if (!existingAlbum) {
            return {
                success: false,
                message: 'Album not found in Lidarr database'
            };
        }

        const refusal = refusalFor(existingAlbum, release);
        if (refusal)
            return await refuse(refusal, existingAlbum.id, baseUrl, apiKey);

        // Lidarr holds every track of its chosen release, so a search would only re-download it as an "upgrade"
        if (isComplete(existingAlbum)) {
            return {
                success: true,
                message: 'Album complete in Lidarr, not searched'
            };
        }

        const pin = release && releaseChange(existingAlbum, release);
        if (await wouldBeUndone(pin, existingAlbum, lidarrUrl, apiKey))
            return { success: false, ...NOT_LOADED };

        if (!existingAlbum.monitored || pin?.change) {
            const updateUrl = `${baseUrl}/api/v1/album/${existingAlbum.id}`;

            await withRetry(
                () => axios.put(updateUrl, {
                    ...existingAlbum,
                    ...pin?.change,
                    monitored: true
                }, {
                    headers: {
                        'X-Api-Key': apiKey,
                        'Content-Type': 'application/json'
                    },
                    timeout: LIDARR_TIMEOUT_MS
                })
            );
        }

        // Trigger album search to start download
        await sendCommand(baseUrl, apiKey, { name: 'AlbumSearch', albumIds: [existingAlbum.id] });

        const monitoring = existingAlbum.monitored ? 'Album already monitored' : 'Album set to monitored';

        return {
            success: true,
            message: [monitoring, pin?.note, 'search triggered'].filter(Boolean).join(', ')
        };

    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Unknown error';

        return {
            success: false,
            message: `Failed to monitor/search album: ${message}`
        };
    }
}

/** A refresh that runs now undoes a pin at its end. */
async function wouldBeUndone(pin: ReleaseChange | undefined, album: LidarrAlbum, lidarrUrl: string, apiKey: string) {
    return pin?.change?.anyReleaseOk === false && isRefreshing(lidarrUrl, apiKey, album);
}

/** Lidarr drops an add's refresh when it is busy with the artist, and may then never load the album: ask again. */
async function refuse(refusal: Refusal, albumId: number, baseUrl: string, apiKey: string) {
    // If this fails, the next try asks
    if (refusal.notLoaded)
        await sendCommand(baseUrl, apiKey, { name: 'RefreshAlbum', albumId }).catch(() => null);

    return { success: false, ...refusal };
}

async function sendCommand(baseUrl: string, apiKey: string, command: { name: string; albumIds?: number[]; albumId?: number }) {
    await withRetry(
        () => axios.post(`${baseUrl}/api/v1/command`, command, {
            headers: {
                'X-Api-Key': apiKey,
                'Content-Type': 'application/json'
            },
            timeout: LIDARR_TIMEOUT_MS
        })
    );
}

function isComplete({ statistics }: LidarrAlbum) {
    return !!statistics && statistics.totalTrackCount > 0 && statistics.trackFileCount >= statistics.totalTrackCount;
}

const heldBy = (album: LidarrAlbum, selected: LidarrRelease): Refusal => ({
    message: `Lidarr's album "${album.title}" is set to its release "${selected.title}" and holds one release per album, so this one was not searched`,
    heldRelease: selected.title
});

/** Why the album must not be searched for the album sent, if it must not. */
function refusalFor(album: LidarrAlbum, release: SpotifyRelease | undefined): Refusal | undefined {
    const held = pinnedToOtherRecording(album, release?.id);
    if (held)
        return held;

    // No statistics until Lidarr has loaded the album's tracks: a search now could fetch any release
    if ((release?.pin || release?.required) && !album.statistics)
        return NOT_LOADED;

    return release?.required ? requiredPinRefusal(album, release.id) : undefined;
}

/** An album pinned to another recording than its title, such as a remix another album sent: it cannot hold this one too. */
function pinnedToOtherRecording(album: LidarrAlbum, releaseId: string | undefined): Refusal | undefined {
    const selected = album.releases?.find(release => release.monitored);
    const held = album.anyReleaseOk === false && selected && selected.foreignReleaseId !== releaseId && isOtherRecording(selected.title, album.title);

    return held ? heldBy(album, selected) : undefined;
}

/** Why a release no other will do for cannot be pinned: a search with any release allowed would fetch the original. */
function requiredPinRefusal(album: LidarrAlbum, releaseId: string): Refusal | undefined {
    const releases = album.releases ?? [];
    if (!releases.some(release => release.foreignReleaseId === releaseId))
        return { message: RELEASE_NOT_LISTED_MESSAGE, releaseNotListed: true };

    // Switching the release would drop Lidarr's links to the files it has; a pin, picked by hand or not, is kept
    const selected = releases.find(release => release.monitored);
    const held = selected && selected.foreignReleaseId !== releaseId && (album.statistics?.trackFileCount !== 0 || album.anyReleaseOk === false);

    return held ? heldBy(album, selected) : undefined;
}

function releaseChange(album: LidarrAlbum, release: SpotifyRelease): ReleaseChange {
    if (release.required)
        return selectRelease(album, release.id);

    return release.pin ? pinToRelease(album, release.id) : unpinFromRelease(album, release.id);
}

/**
 * Select Spotify's release and stop Lidarr importing any other release in its place.
 * Only while the album has no files: switching a release drops Lidarr's links to the files it has.
 */
function pinToRelease(album: LidarrAlbum, releaseId: string): ReleaseChange {
    if (album.statistics?.trackFileCount !== 0)
        return {};

    if (!(album.releases ?? []).some(release => release.foreignReleaseId === releaseId))
        return { note: "Spotify's release is not in Lidarr's list" };

    return selectRelease(album, releaseId);
}

function selectRelease(album: LidarrAlbum, releaseId: string): ReleaseChange {
    const releases = album.releases ?? [];
    const pinned = album.anyReleaseOk === false
        && releases.every(release => release.monitored === (release.foreignReleaseId === releaseId));
    if (pinned)
        return {};

    return {
        change: {
            anyReleaseOk: false,
            releases: releases.map(release => ({ ...release, monitored: release.foreignReleaseId === releaseId }))
        },
        note: "the wanted release selected"
    };
}

/** With pinning off, lets an empty album pinned to Spotify's release import any edition again. */
function unpinFromRelease(album: LidarrAlbum, releaseId: string): ReleaseChange {
    if (album.anyReleaseOk !== false || album.statistics?.trackFileCount !== 0)
        return {};

    // Another selected release was picked by hand, not pinned by this sync
    const selected = (album.releases ?? []).filter(release => release.monitored);
    if (selected.length !== 1 || selected[0]?.foreignReleaseId !== releaseId)
        return {};

    return { change: { anyReleaseOk: true }, note: "Spotify's release unpinned" };
}
