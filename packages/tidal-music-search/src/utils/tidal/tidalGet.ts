import { getTidalCountry } from "@spotify-to-plex/shared-utils/utils/getTidalCountry";
import { authenticate, getCredentials } from "../../session/credentials";
import { TidalDocument } from "../../types/TidalDocument";
import tidalApiRequest from "../tidalApiRequest";

/** An answer of Tidal's API, for the user's country when one is set. */
export async function tidalGet(path: string, params: Record<string, string[] | string | undefined>) {
    const { expiresAt } = getCredentials();
    if (!expiresAt || Date.now() > expiresAt)
        await authenticate();

    const { accessToken } = getCredentials();
    if (!accessToken)
        throw new Error('Tidal gave no access token');

    const { data } = await tidalApiRequest<TidalDocument>(accessToken, `https://openapi.tidal.com/v2${path}`, { countryCode: getTidalCountry(), ...params });

    return data;
}
