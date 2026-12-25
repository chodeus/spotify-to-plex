import { PlexSettings } from './PlexSettings';

/** plex.json. With a valid ENCRYPTION_KEY the tokens are in sealed, and token is empty: a version that cannot read them then asks for a sign-in. */
export type SavedPlexSettings = PlexSettings & {
  readonly sealed?: string;
}
