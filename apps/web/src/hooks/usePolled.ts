import { errorBoundary } from "@/helpers/errors/errorBoundary";
import axios from "axios";
import { useCallback, useEffect, useState } from "react";

const EVERY_MS = 30_000;

/** failed: whether the last read did; data then holds the answer before it. */
export type Polled<T> = { data?: T; failed: boolean };

/** The answer of a GET, read again every 30 seconds and at once on reload; until the first one, the state given. */
export function usePolled<T>(url: string, first?: Polled<T>) {
    const [state, setState] = useState<Polled<T>>(first ?? { failed: false });
    const [reloads, setReloads] = useState(0);
    const reload = useCallback(() => setReloads(count => count + 1), []);

    useEffect(() => {
        const controller = new AbortController();
        const load = () => {
            errorBoundary(async () => {
                const { data } = await axios.get<T>(url, { signal: controller.signal, timeout: EVERY_MS / 2 });
                setState({ data, failed: false });
            }, (error: unknown) => {
                if (!axios.isCancel(error))
                    setState(({ data }) => ({ data, failed: true }));
            }, true);
        };

        load();
        const timer = setInterval(load, EVERY_MS);

        return () => {
            clearInterval(timer);
            controller.abort();
        };
    }, [reloads, url]);

    return { ...state, reload };
}
