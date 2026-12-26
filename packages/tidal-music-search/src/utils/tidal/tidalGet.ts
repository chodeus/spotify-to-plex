import { authenticate, getCredentials } from "../../session/credentials";
import { TidalDocument } from "../../types/TidalDocument";
import tidalApiRequest from "../tidalApiRequest";

/** An answer of Tidal's API for the user's country. */
export async function tidalGet(path: string, params: Record<string, string[] | string | undefined>) {
    const { expiresAt } = getCredentials();
    if (!expiresAt || Date.now() > expiresAt)
        await authenticate();

    const { accessToken } = getCredentials();
    if (!accessToken)
        throw new Error('Tidal gave no access token');

    const country = process.env.TIDAL_API_COUNTRY_CODE?.trim().toUpperCase() ?? '';
    // Tidal takes two letters only
    const countryCode = /^[A-Z]{2}$/.test(country) ? country : 'NL';
    const { data } = await tidalApiRequest<TidalDocument>(accessToken, `https://openapi.tidal.com/v2${path}`, { countryCode, ...params });

    return data;
}
