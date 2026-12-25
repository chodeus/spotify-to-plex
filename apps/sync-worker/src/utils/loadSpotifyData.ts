import { getAccessToken } from "@spotify-to-plex/shared-utils/spotify/getAccessToken";
import { getLikedSongs } from "@spotify-to-plex/shared-utils/spotify/getLikedSongs";
import { getSpotifyData } from "@spotify-to-plex/shared-utils/spotify/getSpotifyData";
import { RateLimitExceededError } from "@spotify-to-plex/shared-utils/spotify/RateLimitExceededError";
import { withoutAccount } from "@spotify-to-plex/shared-utils/spotify/withoutAccount";
import { getStorageDir } from "@spotify-to-plex/shared-utils/utils/getStorageDir";
import { SpotifyCredentials } from "@spotify-to-plex/shared-types/spotify/SpotifyCredentials";
import { SpotifyApi } from "@spotify/web-api-ts-sdk";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** A Spotify item with its tracks. waitOutLimit false: fail at once when Spotify limits the app. */
export async function loadSpotifyData(uri: string, user?: string, simplified: boolean = false, waitOutLimit: boolean = true) {
    if (!process.env.SPOTIFY_API_CLIENT_ID?.trim() || !process.env.SPOTIFY_API_CLIENT_SECRET?.trim())
        throw new Error("Spotify Credentials missing. Please add the environment variables to use this feature.");

    // Handle liked songs URI pattern
    if (uri.startsWith('spotify:liked:')) {
        const userId = uri.slice('spotify:liked:'.length).trim();

        // Get user's access token (REQUIRED for liked songs)
        const accessToken = await getAccessToken(userId);
        if (!accessToken) 
            throw new Error(`User authentication required for liked songs. Please reconnect Spotify for user ID: ${userId}`);

        // Load spotify.json to get user's display name
        const credentialsPath = join(getStorageDir(), "spotify.json");
        if (!existsSync(credentialsPath)) 
            throw new Error("No users are currently connected.");

        const users: SpotifyCredentials[] = JSON.parse(readFileSync(credentialsPath, "utf8"));
        const userCredentials = users.find(u => u.user.id === userId);

        if (!userCredentials) 
            throw new Error(`User not found: ${userId}`);

        // Create SpotifyApi with user token
        const api = SpotifyApi.withAccessToken(process.env.SPOTIFY_API_CLIENT_ID, accessToken);

        // Call getLikedSongs and return result
        const result = await getLikedSongs(api, userId, userCredentials.user.name, simplified);

        if (!result) 
            throw new Error(`Failed to fetch liked songs for user: ${userId}`);

        return result;
    }

    const accessToken = await getAccessToken(user);
    const load = (api: SpotifyApi) => getSpotifyData(api, uri, simplified, waitOutLimit);
    const asApp = () => load(SpotifyApi.withClientCredentials(process.env.SPOTIFY_API_CLIENT_ID!, process.env.SPOTIFY_API_CLIENT_SECRET!));
    if (!accessToken)
        return asApp().catch((error: unknown) => { throw withoutAccount(error, user) });

    try {
        return await load(SpotifyApi.withAccessToken(process.env.SPOTIFY_API_CLIENT_ID, accessToken));
    } catch (error) {
        // Spotify gives the app itself no playlist's tracks, and limits it together with its accounts
        if (!uri.startsWith('spotify:album:') || error instanceof RateLimitExceededError)
            throw error;

        console.log(`User token failed for ${uri}, retrying with client credentials...`);

        // The account's own answer says more than the retry's, unless Spotify now limits the app
        return asApp().catch((retryError: unknown) => { throw retryError instanceof RateLimitExceededError ? retryError : error });
    }
}
