import BackLink from "@/components/BackLink";
import LargePlaylistDialog from "@/components/LargePlaylistDialog";
import PlexPlaylist from "@/components/PlexPlaylist";
import { errorBoundary } from "@/helpers/errors/errorBoundary";
import { getErrorMessage } from "@/helpers/errors/getErrorMessage";
import { groupNames } from "@/helpers/playlistCard";
import MainLayout from "@/layouts/MainLayout";
import type { GetSpotifyAlbum } from "@spotify-to-plex/shared-types/spotify/GetSpotifyAlbum";
import type { GetSpotifyPlaylist } from "@spotify-to-plex/shared-types/spotify/GetSpotifyPlaylist";
import type { SavedItem } from "@spotify-to-plex/shared-types/spotify/SavedItem";
import { Alert, AlertTitle, Box, Button, CircularProgress } from "@mui/material";
import axios from "axios";
import type { NextPage } from "next";
import Router, { useRouter } from "next/router";
import { useCallback, useEffect, useMemo, useState } from "react";

const LARGE = 100;

const Page: NextPage = () => {
    const { isReady, query: { id } } = useRouter();
    const [playlist, setPlaylist] = useState<GetSpotifyAlbum | GetSpotifyPlaylist>();
    const [items, setItems] = useState<SavedItem[]>([]);
    const [error, setError] = useState('');
    // Undefined until chosen, on a playlist that asks for it
    const [fast, setFast] = useState<boolean>();

    const loadItems = useCallback(async () => {
        const { data } = await axios.get<SavedItem[]>('/api/saved-items');
        setItems(data);

        return data;
    }, []);
    const load = useCallback(() => {
        setError('');
        errorBoundary(async () => {
            const saved = await loadItems();
            if (!saved.some(item => item.id === id))
                throw new Error('It is not on the Playlists page. It may have been removed.');

            const { data } = await axios.get<GetSpotifyAlbum | GetSpotifyPlaylist>(`/api/spotify/items/${encodeURIComponent(String(id))}?full=1`);
            setPlaylist(data);
        }, (loadError: unknown) => setError(getErrorMessage(loadError)), true);
    }, [id, loadItems]);
    useEffect(() => {
        if (isReady)
            load();
    }, [isReady, load]);
    const onItemChanged = useCallback(() => { errorBoundary(loadItems); }, [loadItems]);
    const onLeave = useCallback(() => { Router.push('/'); }, []);

    const labels = useMemo(() => groupNames(items), [items]);
    const item = items.find(saved => saved.id === id);
    // An album is always matched as a whole, so there is no fast way
    const asks = playlist?.type === 'spotify-playlist' && playlist.tracks.length > LARGE && fast === undefined;

    return (
        <MainLayout title={item?.title ?? 'Playlist'} heading={false}>
            <BackLink href="/">Playlists</BackLink>
            {!!error &&
                <Alert severity="error" action={<Button color="inherit" onClick={load}>Try again</Button>}>
                    <AlertTitle>
                        The songs could not be loaded
                    </AlertTitle>
                    {error}
                </Alert>
            }
            {!error && !playlist &&
                <Box role="status" sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, py: 8, fontSize: 18 }}>
                    <CircularProgress size={28} />
                    Loading the songs...
                </Box>
            }
            {!!asks && <LargePlaylistDialog onClose={onLeave} onContinue={setFast} />}
            {!!playlist && !!item && !asks && <PlexPlaylist playlist={playlist} item={item} labels={labels} fast={!!fast} onItemChanged={onItemChanged} />}
        </MainLayout>
    );
};

export default Page;
