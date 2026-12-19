import type { UnmappedAlbum, UnmappedStage } from './UnmappedAlbum';

/** Which row an album gets, and what that row needs. */
export type UnmappedListing = Pick<UnmappedAlbum, 'releases_without_status' | 'held_release' | 'musicbrainz_release_group_id'> & { stage: UnmappedStage };
