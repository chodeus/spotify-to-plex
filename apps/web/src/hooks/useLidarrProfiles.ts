import { errorBoundary } from "@/helpers/errors/errorBoundary";
import { getErrorMessage } from "@/helpers/errors/getErrorMessage";
import axios from "axios";
import { useCallback, useEffect, useState } from "react";

export type LidarrProfile = { id: number; name: string };
type Profiles = { qualityProfiles: LidarrProfile[]; metadataProfiles: LidarrProfile[] };

// Long enough to type an address without asking at each letter
const TYPING_MS = 600;

/** The profiles that the Lidarr at an address has, or why they could not be read. */
export function useLidarrProfiles(url: string) {
    const [answer, setAnswer] = useState<{ url: string; profiles?: Profiles; problem?: string }>();
    const [reloads, setReloads] = useState(0);
    const reload = useCallback(() => setReloads(count => count + 1), []);

    useEffect(() => {
        if (!url)
            return;

        const controller = new AbortController();
        const load = () => {
            errorBoundary(async () => {
                const { data } = await axios.post<Profiles | { error: string }>('/api/lidarr/profiles', { url }, { signal: controller.signal });
                setAnswer('error' in data ? { url, problem: data.error } : { url, profiles: data });
            }, (error: unknown) => {
                if (!axios.isCancel(error))
                    setAnswer({ url, problem: getErrorMessage(error) });
            }, true);
        };
        const timer = setTimeout(load, TYPING_MS);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [reloads, url]);

    // An answer from the address before says nothing about this one
    const { profiles, problem } = answer?.url === url ? answer : {};

    return { profiles, problem, reload };
}
