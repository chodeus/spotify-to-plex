/**
 * The outcome of resolving a Spotify album to MusicBrainz. "not-found" means
 * MusicBrainz answered and had nothing; "unavailable" means it never answered,
 * which is not the same thing and must not be remembered as a miss.
 */
export type MusicBrainzLookup =
    // releaseId: the release the album's Spotify URL leads to, or a release that is another recording: the one an address of its Apple Music album leads to, the one a
    // MusicBrainz release id names, or the name search's; absent otherwise. releaseRequired: that release is another recording than its group's title, so no other will do (never a pseudo-release)
    | { status: 'found'; releaseGroupId: string; artistId: string; releaseId?: string; releaseRequired?: boolean }
    | { status: 'not-found' }
    | { status: 'unavailable' };
