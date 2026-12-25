import { canEncrypt } from '@spotify-to-plex/shared-utils/security/constants';
import { protectSecretFiles } from '@spotify-to-plex/shared-utils/utils/protectSecretFiles';
import { SavedPlexSettings } from '../types/SavedPlexSettings';
import { readJSON } from '../utils/fileUtils';
import { getSettings } from './getSettings';
import { updateSettings } from './updateSettings';

/** For the start: what an older version saved gets this version's protection, and the log says what stays without it. */
export async function secureSavedSecrets() {
    protectSecretFiles();
    if (!canEncrypt)
        console.warn('⚠️  ENCRYPTION_KEY is missing or not 64 hexadecimal characters: the Plex sign-in is saved as plain text, and no Spotify account can connect. Make a key with: openssl rand -hex 32');

    const saved = await readJSON<SavedPlexSettings>('plex.json');
    if (saved?.token || saved?.serverToken)
        await updateSettings({});

    const { token } = await getSettings();
    if (canEncrypt && saved?.sealed && !token)
        console.warn('⚠️  The saved Plex sign-in was encrypted with another ENCRYPTION_KEY: put that key back, or sign in to Plex again');
}
