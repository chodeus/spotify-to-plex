/**
 * The outcome of resolving a Spotify album to MusicBrainz. "not-found" means
 * MusicBrainz answered and had nothing; "unavailable" means it never answered,
 * which is not the same thing and must not be remembered as a miss.
 */
export type MusicBrainzLookup =
    // releaseId: the release the album's id leads to (its Spotify URL's, or the id's own when it is MusicBrainz's), or the name search's
    // release that is another recording; absent when a release group matched. releaseRequired: that release is another recording than its group's title, so no other will do (never a pseudo-release)
    | { status: 'found'; releaseGroupId: string; artistId: string; releaseId?: string; releaseRequired?: boolean }
    | { status: 'not-found' }
    | { status: 'unavailable' };
