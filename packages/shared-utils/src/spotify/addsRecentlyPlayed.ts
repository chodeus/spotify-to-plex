import type { SpotifyUser } from "@spotify-to-plex/shared-types/spotify/SpotifyUser";

/** Whether the nightly sync adds the playlists and albums this account played lately: an older version saved it as two switches. */
export function addsRecentlyPlayed({ sync, recentContext }: SpotifyUser) {
    return !!sync && !!recentContext;
}
