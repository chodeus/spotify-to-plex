import { GetSpotifyPlaylist } from "@spotify-to-plex/shared-types/spotify/GetSpotifyPlaylist";
import { Page, PlaylistedTrack, SpotifyApi, Track } from "@spotify/web-api-ts-sdk";
import { mapSpotifyTracks } from "./mapSpotifyTracks";

// ~350ms between pages keeps well under Spotify's ~180 requests/minute
const PAGE_DELAY = 350;

/**
 * The first page of a playlist's tracks from the dedicated endpoint. Returns
 * null rather than throwing so a refusal just falls through to whatever
 * the caller was going to do anyway.
 */
async function fetchTracksPage(id: string, accessToken?: string): Promise<Page<PlaylistedTrack<Track>> | null> {
    if (!accessToken)
        return null;

    try {
        const response = await fetch(`https://api.spotify.com/v1/playlists/${id}/tracks?limit=100`, {
            headers: { 'Authorization': `Bearer ${accessToken}` }
        });

        if (!response.ok) {
            // A 403 is Spotify withholding the tracks: the caller logs that in one plain line
            if (response.status !== 403)
                console.error(`❌ Playlist ${id} tracks endpoint refused: ${response.status} ${response.statusText}`);

            return null;
        }

        return await response.json() as Page<PlaylistedTrack<Track>>;
    } catch (_e: unknown) {
        console.error(`❌ Playlist ${id} tracks endpoint unreachable`);

        return null;
    }
}

/** A playlist from Spotify's API: 'not-found' when it has none at that id, null when it does not give the tracks. */
export async function getSpotifyPlaylist(api: SpotifyApi, id: string, simplified: boolean) {


    try {
        const tokenInfo = await api.getAccessToken();
        const result = await api.playlists.getPlaylist(id)
        const playlist: GetSpotifyPlaylist = {
            type: "spotify-playlist",
            id: result.id,
            title: result.name,
            owner: result.owner?.display_name || 'Unknown',
            image: result.images?.[0]?.url || '',
            tracks: []
        }

        // Spotify Web API change (rolled out late 2024): user-authenticated
        // /playlists/{id} responses now return the tracks page under `items`
        // instead of `tracks`, and each entry exposes the track object as
        // `item` instead of `track`. Read both shapes so the function keeps
        // working for any account or region still on the legacy response.
        // Pick whichever field actually holds a page of tracks: `??` alone would
        // take an `items` field that is present but not a tracks page, and skip
        // a perfectly good legacy `tracks` alongside it.
        let tracksPage: Page<PlaylistedTrack<Track>> | null | undefined = [(result as any).items, (result as any).tracks]
            .find((page) => Array.isArray(page?.items)) as Page<PlaylistedTrack<Track>> | undefined;

        // A playlist the connected user follows but does not own can come back
        // with no tracks page at all. Ask the dedicated endpoint before giving
        // up on the API and handing the playlist to the scraper
        if (!tracksPage?.items)
            tracksPage = await fetchTracksPage(id, tokenInfo?.access_token);

        // No tracks page: withheld (Spotify does that for many playlists, and for every client_credentials call), refused or unreachable
        if (!tracksPage?.items) {
            console.log(`Playlist ${id}: the Spotify API did not return its tracks; falling back to SpotifyScraper if it is configured`);

            return null;
        }

        playlist.tracks = mapSpotifyTracks(tracksPage.items);
        if (simplified)
            return playlist;

        let nextUrl: string | null = tracksPage.next
        while (nextUrl) {

            const response = await fetch(nextUrl, {
                headers: {
                    'Authorization': `Bearer ${tokenInfo?.access_token}`
                }
            });

            // A partial read would sync as a shrunken playlist. Fail the API path
            // instead, so the caller falls back to the scraper, which pages itself
            if (!response.ok)
                throw new Error(`Page fetch failed: ${response.status} ${response.statusText}`);

            const loadMore = await response.json() as Page<PlaylistedTrack<Track>>;
            if (!Array.isArray(loadMore.items))
                throw new Error(`Page fetch returned no items`);

            playlist.tracks = playlist.tracks.concat(mapSpotifyTracks(loadMore.items));
            nextUrl = loadMore.next

            if (nextUrl)
                await new Promise(resolve => { setTimeout(resolve, PAGE_DELAY) });
        }

        return playlist;

    } catch (e) {
        // Spotify's own mixes and radios answer 404 to the Web API; the caller falls back to SpotifyScraper when configured
        if (isNotFound(e)) {
            console.log(`Playlist ${id} is not available through the Spotify API (404); falling back to SpotifyScraper if it is configured`);

            return 'not-found' as const;
        }

        console.error("❌ Error in getSpotifyPlaylist:", e);

        return null;
    }
}

// The SDK's response validator throws a plain Error, with the status only in its message
export function isNotFound(error: unknown) {
    return error instanceof Error && /^Unrecognised response code: 404\b/.test(error.message);
}
