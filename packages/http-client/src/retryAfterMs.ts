import { httpStatusOf } from './httpStatusOf';

// A server asking for longer than this is down for the run, not pacing it
const MAX_WAIT_MS = 60_000;

/** The wait a 429 or 5xx asks for in its Retry-After header, or in the header named, in ms; undefined when it names none. */
export function retryAfterMs(error: unknown, name = 'retry-after') {
    const status = httpStatusOf(error);
    if (status !== 429 && !(status && status >= 500))
        return;

    const header = (error as { response?: { headers?: Record<string, unknown> } }).response?.headers?.[name];
    if ((typeof header !== 'string' || !header.trim()) && typeof header !== 'number')
        return;

    // Either delay-seconds or an HTTP date
    const seconds = Number(header);
    const wait = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(String(header)) - Date.now();
    // A date already past or a negative delay names no wait, not a zero one
    if (!Number.isFinite(wait) || wait < 0)
        return;

    return Math.min(wait, MAX_WAIT_MS);
}
