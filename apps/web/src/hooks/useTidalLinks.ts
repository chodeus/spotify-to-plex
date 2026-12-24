import { errorBoundary } from "@/helpers/errors/errorBoundary";
import { getErrorMessage } from "@/helpers/errors/getErrorMessage";
import { sortByTidal, type TidalLinks } from "@/helpers/tidalLinks";
import type { GetTidalTracksResponse } from "@/pages/api/tidal";
import type { GetSpotifyAlbum } from "@spotify-to-plex/shared-types/spotify/GetSpotifyAlbum";
import type { GetSpotifyPlaylist } from "@spotify-to-plex/shared-types/spotify/GetSpotifyPlaylist";
import type { Track } from "@spotify-to-plex/shared-types/spotify/Track";
import axios from "axios";
import { useCallback, useEffect, useRef, useState } from "react";

/** A song whose lookup failed gets no entry: an empty one means that Tidal does not have it. */
const withAnswers = (links: TidalLinks, answers: GetTidalTracksResponse[]): TidalLinks => new Map([...links, ...answers.filter(({ failed }) => !failed).map(({ id, tidal_ids = [] }) => [id, tidal_ids] as const)]);

/** The songs' links on Tidal: the ones found before, and the others on request. */
export function useTidalLinks(playlist: GetSpotifyAlbum | GetSpotifyPlaylist, tracks: Track[]) {
    // Whether Tidal is set up; undefined until that is known
    const [ready, setReady] = useState<boolean>();
    const [links, setLinks] = useState<TidalLinks>(() => new Map());
    const [progress, setProgress] = useState<{ done: number; of: number }>();
    // Why a request failed: the first one says enough
    const [problem, setProblem] = useState('');
    const running = useRef<AbortController>(undefined);

    // Read once, for the songs that the window opens with: later ones are among them
    const [openedWith] = useState(tracks);
    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        errorBoundary(async () => {
            const { data: { ok } } = await axios.get<{ ok: boolean }>('/api/tidal/valid', { signal });
            try {
                if (ok) {
                    const { data } = await axios.post<GetTidalTracksResponse[]>('/api/tidal/cached', { items: openedWith }, { signal });
                    setLinks(before => withAnswers(before, data));
                }
            } finally {
                // Also without the links found before: the songs can still be looked up
                setReady(ok);
            }
        }, (error: unknown) => {
            if (!axios.isCancel(error))
                setProblem(getErrorMessage(error));
        }, true);

        return () => controller.abort();
    }, [openedWith]);

    const load = useCallback(() => {
        const controller = new AbortController();
        const { signal } = controller;
        running.current = controller;
        const { type, id, title } = playlist;
        const { notAsked } = sortByTidal(tracks, links);
        setProblem('');
        setProgress({ done: 0, of: notAsked.length });

        const lookUp = async () => {
            // An album is looked up as a whole
            for (const items of type === 'spotify-album' ? [notAsked] : notAsked.map(track => [track])) {
                try {
                    const { data } = await axios.post<GetTidalTracksResponse[]>('/api/tidal', type === 'spotify-album' ? { type, items, album: { id, title } } : { type, items }, { signal });
                    setLinks(before => withAnswers(before, data));
                    if (data.some(({ failed }) => failed))
                        setProblem(first => first === '' ? 'Tidal did not answer' : first);
                } catch (error) {
                    if (signal.aborted)
                        break;

                    setProblem(first => first === '' ? getErrorMessage(error) : first);
                }

                setProgress(before => before && { ...before, done: before.done + items.length });
            }

            setProgress(undefined);
        };
        lookUp();
    }, [links, playlist, tracks]);

    const cancel = useCallback(() => running.current?.abort(), []);
    useEffect(() => cancel, [cancel]);

    return { ready, links, progress, problem, load, cancel };
}
