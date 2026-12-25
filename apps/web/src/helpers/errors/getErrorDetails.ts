import axios from "axios";

/** What helps to find the cause: the request that failed, or where in the app it went wrong. */
export function getErrorDetails(error: unknown) {
    if (!axios.isAxiosError(error))
        return error instanceof Error ? error.stack : undefined;

    const { config, response, code } = error;

    return `${config?.method?.toUpperCase()} ${config?.url}: ${response?.status ?? code}`;
}
