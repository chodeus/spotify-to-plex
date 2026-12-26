import axios, { AxiosError, AxiosRequestConfig, AxiosResponse } from "axios";
import qs from "qs";
import { httpStatusOf } from "@spotify-to-plex/http-client/httpStatusOf";
import { retryAfterMs } from "@spotify-to-plex/http-client/retryAfterMs";

const RETRIES = 2;
// For a limit that names no wait
const RETRY_MS = 2000;

export default async function tidalApiRequest<T = any>(accessToken: string, url: string, params: AxiosRequestConfig['params']): Promise<AxiosResponse<T>> {
    for (let attempt = 0; ; attempt++) {
        try {
            return await axios.get<T>(url, {
                headers: { Authorization: `Bearer ${accessToken}` },
                timeout: 30_000,
                params,
                paramsSerializer: params => qs.stringify(params, { arrayFormat: "repeat" })
            });
        } catch (error) {
            if (attempt >= RETRIES || httpStatusOf(error) !== 429)
                throw error instanceof AxiosError ? new Error(`Failed Tidal API query: ${JSON.stringify(error.response?.data ?? error.message)}`) : error;

            await new Promise(resolve => { setTimeout(resolve, retryAfterMs(error) ?? RETRY_MS) });
        }
    }
}
