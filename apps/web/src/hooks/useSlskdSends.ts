import { sendToSlskd, type SlskdOutcome } from "@/helpers/sendToSlskd";
import type { Track } from "@spotify-to-plex/shared-types/spotify/Track";
import { useCallback, useEffect, useRef, useState } from "react";

/** Sends songs to SLSKD, by their id: one, or several in turn. A song that is on the list twice is one download. */
export function useSlskdSends(songs: Track[]) {
    const [outcomes, setOutcomes] = useState<ReadonlyMap<string, SlskdOutcome>>(() => new Map());
    const [sending, setSending] = useState<ReadonlySet<string>>(() => new Set());
    const [progress, setProgress] = useState<{ at: number; of: number }>();
    const requests = useRef(new Map<string, AbortController>());
    const batch = useRef({ stopped: false, id: '' });
    // As it is now: a song matched by hand while the others are sent is no longer missing
    const listed = useRef(songs);
    listed.current = songs;

    const sendSong = useCallback(async (id: string) => {
        const song = listed.current.find(other => other.id === id);
        if (!song || requests.current.has(id))
            return;

        const request = new AbortController();
        requests.current.set(id, request);
        setSending(new Set(requests.current.keys()));
        const outcome = await sendToSlskd(song, request.signal);
        requests.current.delete(id);
        setSending(new Set(requests.current.keys()));
        if (outcome)
            setOutcomes(before => new Map(before).set(id, outcome));
    }, []);

    const send = useCallback((id: string) => {
        sendSong(id);
    }, [sendSong]);

    const stop = useCallback((id: string) => requests.current.get(id)?.abort(), []);

    const sendAll = useCallback((ids: string[]) => {
        const run = { stopped: false, id: '' };
        batch.current = run;
        const sendInTurn = async () => {
            for (const [index, id] of ids.entries()) {
                if (run.stopped)
                    break;

                run.id = id;
                setProgress({ at: index + 1, of: ids.length });
                await sendSong(id);
            }

            setProgress(undefined);
        };
        sendInTurn();
    }, [sendSong]);

    const stopAll = useCallback(() => {
        batch.current.stopped = true;
        stop(batch.current.id);
    }, [stop]);

    // A closed window sends no further songs; the one on its way is left to finish
    useEffect(() => () => { batch.current.stopped = true; }, []);

    return { outcomes, sending, progress, send, stop, sendAll, stopAll };
}
