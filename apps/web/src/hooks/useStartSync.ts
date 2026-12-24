import { errorBoundary } from "@/helpers/errors/errorBoundary";
import { getErrorMessage } from "@/helpers/errors/getErrorMessage";
import type { SyncType } from "@spotify-to-plex/shared-types/common/sync";
import axios from "axios";
import { enqueueSnackbar } from "notistack";
import { useCallback, useState } from "react";

/** Starts one part of the sync, or all of it, and says whether it started. */
export function useStartSync(type: SyncType | 'all', onStarted?: () => void) {
    const [starting, setStarting] = useState(false);

    const onStart = useCallback(() => {
        setStarting(true);
        errorBoundary(async () => {
            await axios.post(`/api/sync/${type}`);
            setStarting(false);
            enqueueSnackbar('Sync started. It runs in the background.', { variant: 'success' });
            onStarted?.();
        }, (error: unknown) => {
            setStarting(false);
            enqueueSnackbar(`Sync not started. ${getErrorMessage(error)}`, { variant: 'error', autoHideDuration: 8000 });
        }, true);
    }, [onStarted, type]);

    return { starting, onStart };
}
