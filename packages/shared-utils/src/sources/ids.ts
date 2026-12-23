// Pure id checks: the web client imports these, so nothing here may touch node:fs

const SPOTIFY_ID = /^[\dA-Za-z]{22}$/;
const MUSICBRAINZ_ID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
// Shorter than a Spotify id, so no id is both
const APPLE_MUSIC_ID = /^\d{1,20}$/;

/** A bare Spotify id: 22 base-62 characters, no uri or url around it. */
export function isSpotifyId(id: unknown): id is string {
    return typeof id === 'string' && SPOTIFY_ID.test(id);
}

/** A bare MusicBrainz id, which is a UUID. */
export function isMusicBrainzId(id: unknown): id is string {
    return typeof id === 'string' && MUSICBRAINZ_ID.test(id);
}

/** A bare Apple Music song or album id: digits only. */
export function isAppleMusicId(id: unknown): id is string {
    return typeof id === 'string' && APPLE_MUSIC_ID.test(id);
}

/** An album id as a playlist's source gives it: Spotify's, a MusicBrainz release id from ListenBrainz, or Apple Music's. */
export function isSourceAlbumId(id: unknown): id is string {
    return isSpotifyId(id) || isMusicBrainzId(id) || isAppleMusicId(id);
}
