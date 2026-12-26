import type { UnmappedAlbum } from '@spotify-to-plex/shared-types/lidarr/UnmappedAlbum';
import { harmonyImportUrl } from '@spotify-to-plex/shared-utils/musicbrainz/importLinks';

// Lidarr's metadata catches up with a new MusicBrainz entry in 2 to 3 hours; past this, something else is wrong
const STUCK_AFTER_MS = 24 * 60 * 60 * 1000;

export type UnmappedGroup = 'harmony' | 'waiting' | 'fix';
export type UnmappedState = { group: UnmappedGroup; label?: string; color?: 'warning' | 'error'; hint?: string };

/** What an album on the list waits for: an import with Harmony, Lidarr's metadata, or a fix by hand. */
export function unmappedState(album: UnmappedAlbum, now: number): UnmappedState {
    const { stage = 'musicbrainz', spotify_album_id, first_seen, found_in_musicbrainz = first_seen, waiting_since = found_in_musicbrainz, releases_without_status: releases = [], held_release } = album;
    switch (stage) {
        case 'lidarr':
            if (now - waiting_since <= STUCK_AFTER_MS)
                return { group: 'waiting', label: 'Waiting for Lidarr', color: 'warning' };

            return { group: 'fix', label: 'Not reaching Lidarr', color: 'error', hint: 'Check in MusicBrainz that the release has a status, such as Official.' };
        case 'loading':
            if (now - waiting_since <= STUCK_AFTER_MS)
                return { group: 'waiting', label: 'Loading in Lidarr', color: 'warning' };

            return { group: 'fix', label: 'Not loading in Lidarr', color: 'error', hint: 'Refresh the album in Lidarr, and look in its log for the reason.' };
        case 'release_status':
            return { group: 'fix', label: 'No release status', color: 'error', hint: releases.length > 1 ? `Set the status on ${releases.length === 2 ? 'both' : `all ${releases.length}`} releases.` : 'Set the status on the release.' };
        case 'shared_album':
            return { group: 'fix', label: 'Shares a Lidarr album', color: 'warning', hint: `Lidarr holds ${held_release ? `the release “${held_release}”` : 'another release of this album'}, so this one was not searched.` };
        default:
            return harmonyImportUrl(spotify_album_id) ? { group: 'harmony' } : { group: 'fix', hint: 'Harmony cannot import this one. Add it to MusicBrainz yourself.' };
    }
}

export function groupCounts(albums: UnmappedAlbum[], now: number) {
    const counts: Record<UnmappedGroup, number> = { harmony: 0, waiting: 0, fix: 0 };

    for (const album of albums)
        counts[unmappedState(album, now).group]++;

    return counts;
}

/** The list in a sentence or two, without the hidden albums. */
export function unmappedSummary(albums: UnmappedAlbum[], now: number) {
    const { harmony, waiting, fix } = groupCounts(albums.filter(album => !album.dismissed), now);
    const others = waiting + fix;
    const parts = harmony === 0 ? [] : [`${harmony} album${harmony === 1 ? '' : 's'} to import with Harmony.`];
    if (others > 0)
        parts.push(`${others} ${harmony > 0 ? 'more' : `album${others === 1 ? '' : 's'}`} ${others === 1 ? 'waits for Lidarr or needs a fix' : 'wait for Lidarr or need a fix'}.`);

    return parts.join(' ') || 'No albums on the list. The ones that Lidarr cannot add show here after its sync.';
}
