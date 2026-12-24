import { errorBoundary } from "@/helpers/errors/errorBoundary";
import axios from "axios";
import { useCallback, useEffect, useState } from "react";

const TIMEOUT_MS = 15_000;

/** failed: whether the last read did; data then holds the answer before it. */
export type Polled<T> = { data?: T; failed: boolean };

/** The answer of a GET, read again 30 seconds after it came, or as given, and at once on reload; until the first one, the state given. */
export function usePolled<T>(url: string, { first = { failed: false }, everyMs = 30_000 }: { first?: Polled<T>; everyMs?: number } = {}) {
    const [state, setState] = useState<Polled<T>>(first);
    const [reloads, setReloads] = useState(0);
    const reload = useCallback(() => setReloads(count => count + 1), []);

    useEffect(() => {
        const controller = new AbortController();
        let timer: ReturnType<typeof setTimeout> | undefined;
        const load = () => {
            errorBoundary(async () => {
                const { data } = await axios.get<T>(url, { signal: controller.signal, timeout: TIMEOUT_MS });
                setState({ data, failed: false });
            }, (error: unknown) => {
                if (!axios.isCancel(error))
                    setState(({ data }) => ({ data, failed: true }));
            }, true).finally(() => {
                // Only now, or a slow answer could replace a newer one
                if (!controller.signal.aborted)
                    timer = setTimeout(load, everyMs);
            });
        };

        load();

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [everyMs, reloads, url]);

    return { ...state, reload };
}
