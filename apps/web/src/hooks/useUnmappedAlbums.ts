import { errorBoundary } from "@/helpers/errors/errorBoundary";
import { getErrorMessage } from "@/helpers/errors/getErrorMessage";
import { unmappedState } from "@/helpers/unmappedAlbums";
import type { UnmappedAlbum } from "@spotify-to-plex/shared-types/lidarr/UnmappedAlbum";
import axios from "axios";
import { enqueueSnackbar } from "notistack";
import { useCallback, useEffect, useRef, useState } from "react";

export type UnmappedAction = 'check' | 'hide';

/** The albums that Lidarr cannot add, the check or hiding of one that goes on, and why its last check here did not send it. */
export function useUnmappedAlbums() {
    const [list, setList] = useState<{ albums: UnmappedAlbum[]; at: number }>();
    const [failed, setFailed] = useState(false);
    const [busy, setBusy] = useState<Record<string, UnmappedAction | undefined>>({});
    const [results, setResults] = useState<Record<string, { message: string; checked: number } | undefined>>({});

    // Only the newest read sets the list: an older one that ends last would bring back an album that was hidden since
    const reads = useRef(0);
    const load = useCallback(async () => {
        const read = ++reads.current;
        let albums: UnmappedAlbum[] | undefined;
        try {
            const { data } = await axios.get<UnmappedAlbum[]>('/api/lidarr/unmapped');
            albums = data;
        } catch { /* said in the page */ }

        if (read === reads.current) {
            setFailed(!albums);
            if (albums)
                setList({ albums, at: Date.now() });
        }

        return albums;
    }, []);
    useEffect(() => { load() }, [load]);

    const check = useCallback(async (album: UnmappedAlbum) => {
        const { spotify_album_id: id, artist_name, album_name } = album;
        const { success, message } = await axios.post<{ success: boolean; message: string }>('/api/lidarr/send-album', { spotify_album_id: id, artist_name, album_name })
            .then(({ data }) => data, (error: unknown) => ({ success: false, message: getErrorMessage(error) }));
        const albums = await load();
        const after = albums ? albums.find(other => other.spotify_album_id === id) : album;
        const now = Date.now();
        // An album that was sent, or now waits for something else, may have left what the page shows
        const stays = !success && after && unmappedState(after, now).label === unmappedState(album, now).label;
        setResults(others => ({ ...others, [id]: stays ? { message, checked: after.last_checked } : undefined }));
        if (!stays)
            enqueueSnackbar(`${artist_name} - ${album_name}: ${message}`, { variant: success ? 'success' : 'info', autoHideDuration: 8000 });
    }, [load]);

    const hide = useCallback((album: UnmappedAlbum) => errorBoundary(async () => {
        await axios.patch('/api/lidarr/unmapped', { spotify_album_id: album.spotify_album_id, dismissed: !album.dismissed });
        await load();
    }), [load]);

    const act = useCallback((album: UnmappedAlbum, action: UnmappedAction) => {
        const { spotify_album_id: id } = album;
        setBusy(others => ({ ...others, [id]: action }));
        (action === 'check' ? check(album) : hide(album)).finally(() => setBusy(others => ({ ...others, [id]: undefined })));
    }, [check, hide]);

    const reload = useCallback(() => {
        setResults({});

        return load();
    }, [load]);

    // A sync that checked the album since makes the result here an old one
    const resultOf = ({ spotify_album_id, last_checked }: UnmappedAlbum) => {
        const result = results[spotify_album_id];

        return result?.checked === last_checked ? result.message : undefined;
    };

    return { list, failed, reload, busy, act, resultOf };
}
