import { errorBoundary } from "@/helpers/errors/errorBoundary";
import { getErrorMessage } from "@/helpers/errors/getErrorMessage";
import { loadBatches } from "@/helpers/plex/loadBatches";
import { withManualPick, type SongMatch } from "@/helpers/plex/withManualPick";
import type { PlexTrack } from "@spotify-to-plex/plex-music-search/types/PlexTrack";
import type { SearchResponse } from "@spotify-to-plex/plex-music-search/types/SearchResponse";
import type { GetSpotifyAlbum } from "@spotify-to-plex/shared-types/spotify/GetSpotifyAlbum";
import type { GetSpotifyPlaylist } from "@spotify-to-plex/shared-types/spotify/GetSpotifyPlaylist";
import type { Track } from "@spotify-to-plex/shared-types/spotify/Track";
import axios from "axios";
import { enqueueSnackbar } from "notistack";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const BATCH = 5;
const UNANSWERED = 'Plex or MusicBrainz did not answer for some songs';

/** Matches a playlist's songs with Plex: loads them, a few at a time, and keeps the ones picked by hand. */
export function usePlaylistMatches(playlist: GetSpotifyAlbum | GetSpotifyPlaylist, fast: boolean) {
    const [found, setFound] = useState<SongMatch[]>([]);
    const [asked, setAsked] = useState<ReadonlySet<string>>(() => new Set());
    const [loading, setLoading] = useState(true);
    // Why a request failed: the first one says enough
    const [loadError, setLoadError] = useState('');
    const running = useRef<AbortController>(undefined);
    // One save at a time per song, in the order picked, so the last pick is the one kept here and in the cache
    const saves = useRef(new Map<string, Promise<unknown>>());

    /** refresh: searches again for every song that was not matched by hand. */
    const load = useCallback(async (refresh: boolean) => {
        running.current?.abort();
        const controller = new AbortController();
        const { signal } = controller;
        running.current = controller;
        setFound([]);
        setAsked(new Set());
        setLoadError('');
        setLoading(true);

        // Plex is asked after the picks being saved, so its answers know them
        await Promise.allSettled(saves.current.values());

        const { id, type, tracks } = playlist;
        const answersFor = async (items: Track[]) => {
            // The route refuses an empty batch
            if (items.length === 0)
                return [];

            const { data } = await axios.post<SearchResponse[]>('/api/plex/tracks', type === 'spotify-album' ? { items, type, album: id } : { items, type, fast, refresh }, { signal });

            return data;
        };

        // An album is looked up as a whole
        for (const { listed, ask } of loadBatches(tracks, type === 'spotify-album' ? tracks.length : BATCH)) {
            try {
                const answers = await answersFor(ask);
                // A cancelled or replaced load stops, so two loads never fill one list
                if (signal.aborted)
                    break;

                // The answer leaves out a song whose lookup went unanswered
                if (ask.some(({ id }) => !answers.some(answer => answer.id === id)))
                    setLoadError(first => first || UNANSWERED);

                setFound(before => [...before, ...answers]);
                setAsked(before => new Set([...before, ...listed.map(({ id }) => id)]));
            } catch (error) {
                if (signal.aborted)
                    break;

                setLoadError(first => first || getErrorMessage(error));
            }
        }

        // A load replaced by another leaves the page to it
        if (running.current === controller)
            setLoading(false);
    }, [fast, playlist]);

    const cancel = useCallback(() => running.current?.abort(), []);

    useEffect(() => {
        load(false);

        return cancel;
    }, [cancel, load]);

    const [pending, setPending] = useState(0);
    const pick = useCallback(({ id, title, artists, album }: Track, song: PlexTrack) => {
        const post = async () => axios.post('/api/plex/cache-manual-match', { spotifyId: id, plexId: song.id });
        // After the save before it whether or not that worked
        const save = (saves.current.get(id) ?? Promise.resolve()).then(post, post);
        saves.current.set(id, save);
        setPending(count => count + 1);
        errorBoundary(async () => {
            // Shown only once saved: a failed save leaves the song as it was
            await save;
            setFound(before => withManualPick(before, { id, title, artist: artists[0] ?? 'Unknown', album, result: [song] }));
            enqueueSnackbar(`Matched ${title} by hand`);
        }, () => enqueueSnackbar(`Couldn't save the match for ${title}`, { variant: 'error' }), true).finally(() => setPending(count => count - 1));
    }, []);

    const matches = useMemo(() => new Map(found.map(match => [match.id, match])), [found]);

    return { matches, asked, loading, loadError, load, cancel, pick, saving: pending > 0 };
}
