import { AxiosRequest } from '@spotify-to-plex/http-client/AxiosRequest';
import { getAPIUrl } from '@spotify-to-plex/shared-utils/utils/getAPIUrl';

type Identity = { MediaContainer?: { machineIdentifier?: string } }

/** The id of the Plex server that answers here; empty when none does. */
export async function plexMachineAt(uri: string) {
    // No token: /identity answers without one, and a host must not get it before it answers as the saved server
    try {
        const result = await AxiosRequest.get<Identity>(getAPIUrl(uri, '/identity'), '');

        return result.data?.MediaContainer?.machineIdentifier ?? '';
    } catch {
        return '';
    }
}
