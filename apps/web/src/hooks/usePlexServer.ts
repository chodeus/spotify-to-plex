import { errorBoundary } from "@/helpers/errors/errorBoundary";
import { getErrorMessage } from "@/helpers/errors/getErrorMessage";
import type { GetPlexResourcesResponse } from "@/pages/api/plex/resources";
import type { GetSettingsResponse } from "@/pages/api/settings";
import axios from "axios";
import { enqueueSnackbar } from "notistack";
import { useCallback, useEffect, useState } from "react";
import { usePolled } from "./usePolled";

/** One connection of one server. */
export type PlexChoice = Pick<GetSettingsResponse, 'id' | 'uri'>;
type Problem = { title: string; text: string };

const CHECK_MS = 5000;
const NO_ANSWER: Problem = { title: 'Plex does not answer on this address', text: 'Pick another connection, then save.' };
// A renewal needs the saved connection in the list: the account signed in now may not have it
const refused = (listed: boolean): Problem => ({ title: 'Plex no longer accepts the saved sign-in', text: listed ? 'Press “Test and save” to renew it.' : 'Pick another connection, then save.' });

const statusOf = (error: unknown) => axios.isAxiosError(error) ? error.response?.status : undefined;

/** The Plex server in use and whether it answers, the connections to pick from, and the test and save of one. */
export function usePlexServer(saved: GetSettingsResponse, onSaved: (settings: GetSettingsResponse) => void) {
    const { data: servers, failed, reload } = usePolled<GetPlexResourcesResponse[]>('/api/plex/resources', { everyMs: 600_000 });
    // While nothing is picked, the saved connection counts
    const [picked, setPicked] = useState<PlexChoice>({});
    const { id = saved.id, uri = saved.uri } = picked;
    // Of the saved connection; nothing while it is checked
    const [health, setHealth] = useState<'ok' | 'refused' | 'silent'>();
    const [saving, setSaving] = useState(false);
    const [problem, setProblem] = useState<Problem>();

    useEffect(() => {
        // Not beside a save: an older check would speak over its result
        if (!saved.uri || saving)
            return;

        const controller = new AbortController();
        errorBoundary(async () => {
            await axios.post('/api/plex/search', { query: 'x' }, { signal: controller.signal, timeout: CHECK_MS });
            setHealth('ok');
        }, (error: unknown) => {
            if (!axios.isCancel(error))
                setHealth(statusOf(error) === 401 ? 'refused' : 'silent');
        }, true);

        return () => controller.abort();
    }, [saved.uri, saving]);

    const onPick = useCallback((connection: PlexChoice) => {
        setPicked(connection);
        // It was about the connection before
        setProblem(undefined);
    }, []);
    const isSaved = id === saved.id && uri === saved.uri;
    const server = servers?.find(server => server.id === saved.id);
    const savedProblem = {
        ok: undefined,
        refused: refused(!!server?.connections.some(connection => connection.uri === saved.uri)),
        silent: NO_ANSWER
    }[isSaved && health || 'ok'];

    const onSave = useCallback(() => {
        setSaving(true);
        setHealth(undefined);
        setProblem(undefined);
        errorBoundary(async () => {
            const { data } = await axios.post<GetSettingsResponse>('/api/settings', { uri, id });
            setSaving(false);
            setHealth('ok');
            enqueueSnackbar('Plex server saved');
            onSaved(data);
        }, (error: unknown) => {
            setSaving(false);
            const noAnswer = statusOf(error) === 502;
            // The check that starts now tells it of the saved one
            if (!noAnswer || !isSaved)
                setProblem(noAnswer ? NO_ANSWER : { title: 'The Plex server was not saved', text: getErrorMessage(error) });

            // The sign-in may be revoked since the list was read: once it cannot be read, the form offers to sign in
            if (!noAnswer)
                reload();
        }, true);
    }, [id, isSaved, onSaved, reload, uri]);

    return { servers, failed, reload, choice: { id, uri }, onPick, onSave, saving, problem: problem ?? savedProblem, health, name: server?.name };
}
