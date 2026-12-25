/* eslint-disable max-depth */
import { GetSpotifyPlaylist } from "@spotify-to-plex/shared-types/spotify/GetSpotifyPlaylist";
import { GetSpotifyScraperData } from "@spotify-to-plex/shared-types/spotify/GetSpotifyScraperData";
import { SpotifyApi } from "@spotify/web-api-ts-sdk";
import axios, { AxiosResponse } from "axios";

import { getSpotifyPlaylist, isNotFound } from "./getSpotifyPlaylist";
import { RateLimitExceededError } from "./RateLimitExceededError";


function albumError(error: unknown) {
    if (isNotFound(error))
        return new Error('Spotify has no album at this link. It may have been removed.');

    if (error instanceof RateLimitExceededError || isRateLimitError(error))
        return new RateLimitExceededError();

    return new Error(`Spotify did not return this album. ${error instanceof Error ? error.message : String(error)}`);
}

/** A playlist as SpotifyScraper reads it. notFound: Spotify's API has none at that id, as it also says of its own mixes. */
async function scrapePlaylist(playlistId: string, simplified: boolean, notFound: boolean) {
    const scraperUrl = process.env.SPOTIFY_SCRAPER_URL?.trim();
    if (!scraperUrl)
        throw new Error(`The Spotify API did not return this playlist's tracks, and SpotifyScraper is not configured. Set the SPOTIFY_SCRAPER_URL environment variable.`);

    let response: AxiosResponse<GetSpotifyScraperData>;
    try {
        const spotifyUrl = `https://open.spotify.com/playlist/${playlistId}`;
        response = await axios.post<GetSpotifyScraperData>(`${scraperUrl}/playlist`, {
            url: spotifyUrl,
            include_album_data: false,
            // Full import (/import/[id] uses ?full=1) and sync need every
            // track; the add-validation call (simplified) stays capped.
            max_tracks: simplified ? 100 : null
        });

    } catch (error) {
        // Reporting every failure as "not available, restart me" hid the real
        // cause (see issue #124) - say what actually went wrong instead.
        let detail: string;
        if (axios.isAxiosError(error) && error.response) {
            if (notFound)
                throw new Error('Spotify did not find this playlist, and SpotifyScraper could not read it. If it does not open in Spotify either, it was deleted or made private. If it does open, the scraper log says why.');

            const { status, data } = error.response;
            detail = `SpotifyScraper returned ${status}: ${typeof data?.error === 'string' ? data.error : JSON.stringify(data)}`;
        } else if (axios.isAxiosError(error))
            detail = `SpotifyScraper at ${scraperUrl} is unreachable (${error.code || error.message}). It might still be starting up.`;
        else
            detail = error instanceof Error ? error.message : String(error);

        throw new Error(`The Spotify API did not return this playlist's tracks, and scraping it failed. ${detail}`)
    }

    if (!response.data) {
        throw new Error(`The Spotify API did not return this playlist's tracks, and SpotifyScraper could not find it either.`)
    }

    return response.data;
}

async function loadAlbum(api: SpotifyApi, id: string, waitOutLimit: boolean) {
    const albumId = id.slice(Math.max(0, id.indexOf('spotify:album:') + 'spotify:album:'.length)).trim();
    try {
        const result = await throughRateLimit(() => api.albums.get(albumId), waitOutLimit)
        // The album answer holds only its first 50 tracks; any failed page fails the album, never a short one
        const items = [...result.tracks.items]
        while (items.length < result.tracks.total) {
            const page = await throughRateLimit(() => api.albums.tracks(albumId, undefined, 50, items.length), waitOutLimit)
            // An empty page short of the total would end the loop on part of the album
            if (page.items.length === 0)
                throw new Error(`Spotify returned ${items.length} of ${result.tracks.total} tracks for album ${albumId}`);

            items.push(...page.items)
        }

        return {
            type: "spotify-album",
            id: result.id,
            title: result.name,
            image: result.images[0]?.url || '',
            tracks: items.map(item => ({
                artist: item.artists[0]?.name,
                id: item.id,
                artists: item.artists.map(artist => artist.name),
                album: result.name,
                album_artist: result.artists[0]?.name,
                title: item.name,
                album_id: result.id,
                duration_ms: item.duration_ms
            }))
        }
    } catch (error) {
        throw albumError(error);
    }
}

function toPlaylist(scraperData: GetSpotifyScraperData, playlistId: string): GetSpotifyPlaylist {
    const images = scraperData.images || [];
    const [image] = images
        .filter((image) => {
            // Keep images without dimensions: SpotifyScraper stopped reporting
            // them, and dropping those would leave every playlist coverless.
            if (typeof image.width !== 'number')
                return true;

            return image.width >= 100;
        })
        .sort((a, b) => {
            return (a.width ?? 0) - (b.width ?? 0);
        });

    const tracks = scraperData.tracks?.map((track) => {

        const { artists, album, id, uri, duration_ms } = track;
        const splitArtists = artists.flatMap(artist =>
            artist.name.split(',').map(name => name.trim())
        );

        return {
            id: id || uri,
            title: track.name || '',
            album: album?.name || '',
            artists: splitArtists,
            album_id: 'unknown',
            duration_ms
        }
    }) || []

    return {
        type: "spotify-playlist",
        id: scraperData.id || playlistId,
        title: scraperData.name || '',
        image: image?.url || '',
        owner: scraperData.owner?.name || '',
        tracks
    }
}

export async function getSpotifyData(api: SpotifyApi, id: string, simplified: boolean = false, waitOutLimit: boolean = false) {

    ////////////////////////////////////////
    // Albums
    ////////////////////////////////////////
    if (id.startsWith('spotify:album:'))
        return loadAlbum(api, id, waitOutLimit);

    ////////////////////////////////////////
    // Playlists
    ////////////////////////////////////////

    // Anything else Spotify-flavoured (artist, track, show, ...) would be sliced
    // into a mangled id below and then reported as a playlist the scraper could not read.
    const spotifyType = id.startsWith('spotify:') ? id.split(':')[1] : undefined;
    if (spotifyType && spotifyType !== 'playlist')
        throw new Error(`This is a Spotify ${spotifyType} link. Only playlists and albums can be imported.`);

    const playlistId = id.slice(Math.max(0, id.indexOf('spotify:playlist:') + 'spotify:playlist:'.length)).trim();
    const playlist = await getSpotifyPlaylist(api, playlistId, simplified)
    
    if (playlist && playlist !== 'not-found')
        return playlist;

    const scraperData = await scrapePlaylist(playlistId, simplified, playlist === 'not-found');

    // The scraper flags a short read its library reported as degraded. Syncing
    // it would shrink the Plex playlist, so fail and let the last good one stand
    if (!simplified && scraperData.truncated)
        throw new Error(`This playlist loaded partially (${scraperData.tracks?.length ?? 0} of ${scraperData.track_count ?? 'an unknown number of'} tracks). Refusing to sync a truncated playlist; the scraper log says why.`)

    const scraped = toPlaylist(scraperData, playlistId);
    if (scraped.tracks.length === 0)
        return null;

    if (!simplified)
        await enrichTracks(api, scraped.tracks, waitOutLimit);

    return scraped;
}

const MAX_RETRIES = 3;

// The SDK's 429 is a plain Error with this whole message; other errors carry the response body, so match no substring
function isRateLimitError(error: any) {
    return error?.status === 429 ||
        error?.statusCode === 429 ||
        error?.message === 'The app has exceeded its rate limits.';
}

function rateLimitBackoff(error: any, attempt: number) {
    const retryAfter = Number.parseInt(error?.headers?.['retry-after'] || error?.response?.headers?.['retry-after'] || '5', 10);

    return Math.min(retryAfter * 1000, 1000 * (2 ** attempt));
}

// The batch loop's 429 rule for one request: wait and retry only when the caller waits the limit out
async function throughRateLimit<T>(request: () => Promise<T>, waitOutLimit: boolean) {
    for (let attempt = 1; ; attempt++) {
        try {
            return await request();
        } catch (error) {
            if (!isRateLimitError(error))
                throw error;

            if (!waitOutLimit)
                throw new RateLimitExceededError();

            if (attempt >= MAX_RETRIES)
                throw error;

            const backoffDelay = rateLimitBackoff(error, attempt);
            console.log(`Rate limited. Waiting ${backoffDelay}ms before retry ${attempt}/${MAX_RETRIES}...`);
            await new Promise(resolve => { setTimeout(resolve, backoffDelay) });
        }
    }
}

type EnrichableTrack = {
    id: string;
    album: string;
    album_artist?: string;
    album_id: string;
    duration_ms?: number;
    isrc?: string;
};

/** Puts Spotify's album and ISRC on the tracks in the list, and its duration on one that has none. A track that Spotify does not give keeps the scraper's data. */
async function enrichTracks(api: SpotifyApi, tracks: GetSpotifyPlaylist['tracks'], waitOutLimit: boolean) {
    // Use Spotify's batch API: up to 50 tracks per request
    const BATCH_SIZE = 50;
    // ~350ms delay = ~171 requests/minute (under the ~180 req/min limit with safety margin)
    const BATCH_DELAY = 350;
    // Set once the batch endpoint answers 403: the rest of the playlist goes one by one, without asking it again
    let batchForbidden = false;

    for (let i = 0; i < tracks.length; i += BATCH_SIZE) {
        const batch = tracks.slice(i, i + BATCH_SIZE);

        // Separate tracks with valid IDs from those without (local files/unavailable)
        const tracksWithIds = batch.filter(track => track.id);
        const trackIds = tracksWithIds.map(track => track.id.replace('spotify:track:', ''));

        // Skip API call if no valid track IDs in batch
        if (trackIds.length === 0) {
            continue;
        }

        if (batchForbidden) {
            tracks.splice(i, BATCH_SIZE, ...await enrichTracksIndividually(api, batch, BATCH_DELAY, waitOutLimit));
            continue;
        }

        let retryCount = 0;
        let success = false;

        while (!success && retryCount < MAX_RETRIES) {
            try {
                // SINGLE API CALL for up to 50 tracks (50x more efficient!)
                const enrichedTracks = await api.tracks.get(trackIds);

                // Map enriched data back to original tracks - only for tracks with IDs
                let enrichedIdx = 0;
                const enrichedBatch = batch.map((track) => {
                    // Skip tracks without IDs (local files/unavailable)
                    if (!track.id) return track;

                    const enrichedTrack = enrichedTracks[enrichedIdx++];
                    if (!enrichedTrack) return track; // Fallback if track not found

                    return {
                        ...track,
                        album: enrichedTrack.album.name,
                        album_artist: enrichedTrack.album.artists?.[0]?.name,
                        album_id: enrichedTrack.album.id,
                        duration_ms: track.duration_ms ?? enrichedTrack.duration_ms,
                        isrc: enrichedTrack.external_ids?.isrc
                    };
                });

                tracks.splice(i, BATCH_SIZE, ...enrichedBatch);
                success = true;

                // Wait between batches (except for the last batch)
                if (i + BATCH_SIZE < tracks.length)
                    await new Promise(resolve => { setTimeout(resolve, BATCH_DELAY) });

            } catch (batchError: any) {
                retryCount++;

                // Restricted-mode (development) apps get 403 on the batch endpoint
                // while the single-track endpoint keeps working
                // The SDK's 403 is a plain Error that starts this way; the body may be empty, and other errors carry theirs
                const isForbidden = batchError.status === 403 ||
                    batchError.statusCode === 403 ||
                    batchError.message?.startsWith('Bad OAuth request');

                if (isRateLimitError(batchError)) {
                    const backoffDelay = rateLimitBackoff(batchError, retryCount);

                    if (!waitOutLimit)
                        throw new RateLimitExceededError()

                    console.log(`Rate limited. Waiting ${backoffDelay}ms before retry ${retryCount}/${MAX_RETRIES}...`);
                    await new Promise(resolve => { setTimeout(resolve, backoffDelay) });
                } else if (isForbidden) {
                    // Batch /v1/tracks?ids= is 403-forbidden for restricted-mode tokens
                    // while single-track lookups still work - enrich one by one instead.
                    // Only 403 falls back: any other error is likely transient, and
                    // retrying it as 50 single calls would just multiply the failure
                    console.log(`Spotify refused the batch track lookup (403); looking the tracks up one at a time (Spotify refuses that lookup to apps in development mode)`);
                    batchForbidden = true;
                    const enrichedBatch = await enrichTracksIndividually(api, batch, BATCH_DELAY, waitOutLimit);
                    tracks.splice(i, BATCH_SIZE, ...enrichedBatch);
                    success = true;
                } else {
                    // For other errors, just log and continue with original track data
                    console.error(`Error enriching batch - ${retryCount}/${MAX_RETRIES}: ${batchError.message}`);
                    success = true; // Don't retry non-rate-limit errors
                }
            }
        }

        if (!success)
            console.error(`Failed to enrich batch after ${MAX_RETRIES} retries. Using original track data.`);
    }
}

async function enrichTracksIndividually<T extends EnrichableTrack>(api: SpotifyApi, batch: T[], delayMs: number, waitOutLimit: boolean): Promise<T[]> {
    const result = [...batch];
    const lookups = result.flatMap((track, index) => (track?.id && !track.id.startsWith('spotify:local:') ? [index] : []));
    let failed = 0;
    let firstError: unknown;

    for (const [done, i] of lookups.entries()) {
        const track = result[i]!;

        try {
            const enrichedTrack = await throughRateLimit(() => api.tracks.get(track.id.replace('spotify:track:', '')), waitOutLimit);
            result[i] = {
                ...track,
                album: enrichedTrack.album.name,
                album_artist: enrichedTrack.album.artists?.[0]?.name,
                album_id: enrichedTrack.album.id,
                duration_ms: track.duration_ms ?? enrichedTrack.duration_ms,
                isrc: enrichedTrack.external_ids?.isrc
            };
        } catch (error) {
            if (error instanceof RateLimitExceededError)
                throw error;

            // Keep the scraper data for tracks that fail individually
            failed++;
            firstError ??= error;

            // Still rate limited after the retries: the rest of this batch would wait the same way, so the next batch tries
            if (isRateLimitError(error)) {
                failed += lookups.length - done - 1;
                break;
            }
        }

        await new Promise(resolve => { setTimeout(resolve, delayMs) });
    }

    if (failed)
        console.error(`❌ Spotify's single-track lookup failed for ${failed} of ${lookups.length} tracks, so they keep the scraper's data with no ISRC: ${firstError instanceof Error ? firstError.message : String(firstError)}`);

    return result;
}
