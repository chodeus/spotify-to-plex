import { unseal } from '@spotify-to-plex/shared-utils/security/unseal';
import { PlexSettings } from '../types/PlexSettings';
import { SavedPlexSettings } from '../types/SavedPlexSettings';
import { readJSON } from '../utils/fileUtils';

export async function getSettings(raw: boolean = false): Promise<PlexSettings> {
    const saved = await readJSON<SavedPlexSettings>('plex.json');
    if (!saved)
        return { id: '', uri: '', token: '' };

    const { sealed, ...plain } = saved;
    // Plain tokens win: an older version signed in after the sealed ones were saved
    const tokens = sealed && !plain.token && !plain.serverToken ? unseal(sealed) as Pick<PlexSettings, 'token' | 'serverToken'> | undefined : undefined;
    const settings: PlexSettings = { ...plain, token: plain.token ?? '', ...tokens };

    if (raw)
        return settings;

    return {
        ...settings,
        token: settings.serverToken || settings.token
    };
}
