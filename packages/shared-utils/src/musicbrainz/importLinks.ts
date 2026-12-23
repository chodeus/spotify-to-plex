// Pure link builders: the web client imports these, so nothing here may touch node:fs
import { isAppleMusicId, isSpotifyId } from '../sources/ids';

/** The sources Harmony combines for an import, as its own form names them. */
const HARMONY_PROVIDERS = ['musicbrainz', 'discogs', 'deezer', 'spotify', 'tidal', 'qobuz', 'beatport'] as const;

/** The album's address at Spotify or Apple Music, by its id there; undefined for any other id. */
function albumUrl(albumId: unknown) {
    if (isSpotifyId(albumId))
        return `https://open.spotify.com/album/${albumId}`;

    // Harmony takes this address with no storefront in it: the region goes beside it
    return isAppleMusicId(albumId) ? `https://music.apple.com/album/${albumId}` : undefined;
}

/** Harmony import URL for an album by its id at Spotify or Apple Music, or undefined without one; never pass a track id. */
export function harmonyImportUrl(albumId: string | undefined, region = 'US'): string | undefined {
    const url = albumUrl(albumId);
    if (!url)
        return;

    const params = new URLSearchParams({ url, gtin: '', region });

    // Harmony takes each provider named, even empty, as one to look the release up in too:
    // the others add what the album's source lacks (label, catalogue numbers, other editions' links)
    for (const provider of HARMONY_PROVIDERS)
        params.append(provider, '');

    return `https://harmony.pulsewidth.org.uk/release?${params.toString()}`;
}

/** A MusicBrainz release's edit page, where its status is set. */
export function musicBrainzReleaseEditUrl(releaseId: string) {
    return `https://musicbrainz.org/release/${encodeURIComponent(releaseId)}/edit`;
}

/** A MusicBrainz release group's page, which lists its releases. */
export function musicBrainzReleaseGroupUrl(releaseGroupId: string) {
    return `https://musicbrainz.org/release-group/${encodeURIComponent(releaseGroupId)}`;
}

/** MusicBrainz's release group search, to check for an entry before importing a duplicate. */
export function musicBrainzSearchUrl(artistName: string, albumName: string) {
    const params = new URLSearchParams({
        query: `${albumName} ${artistName}`.trim(),
        type: 'release_group',
        method: 'indexed'
    });

    return `https://musicbrainz.org/search?${params.toString()}`;
}
