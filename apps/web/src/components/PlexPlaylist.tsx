import { errorBoundary } from "@/helpers/errors/errorBoundary";
import { cardSource, SOURCE_NAMES } from "@/helpers/playlistCard";
import { plexItems, refusedTitles, songCount, sortOut } from "@/helpers/playlistSongs";
import { usePlaylistMatches } from "@/hooks/usePlaylistMatches";
import { usePolled } from "@/hooks/usePolled";
import type { GetPlexPlaylistIdResponse, SavePlexPlaylistResponse } from "@/pages/api/playlists/[id]";
import type { LastSyncs } from "@/pages/api/saved-items/last-sync";
import type { GetSpotifyAlbum } from "@spotify-to-plex/shared-types/spotify/GetSpotifyAlbum";
import type { GetSpotifyPlaylist } from "@spotify-to-plex/shared-types/spotify/GetSpotifyPlaylist";
import type { SavedItem } from "@spotify-to-plex/shared-types/spotify/SavedItem";
import { sourceOfLoaded } from "@spotify-to-plex/shared-utils/sources/sourceLinks";
import { Box } from "@mui/material";
import axios from "axios";
import { enqueueSnackbar } from "notistack";
import { useCallback, useEffect, useMemo, useState } from "react";
import ItemSettingsDialog from "./ItemSettingsDialog";
import LinksDialog from "./LinksDialog";
import MissingSongsDialog from "./MissingSongsDialog";
import PlaylistHeader from "./PlaylistHeader";
import PlaylistMessages from "./PlaylistMessages";
import RenameDialog from "./RenameDialog";
import ReviewDialog from "./ReviewDialog";
import SongList from "./SongList";

type Props = {
    readonly playlist: GetSpotifyAlbum | GetSpotifyPlaylist
    readonly item: SavedItem
    /** The groups in use */
    readonly labels: string[]
    readonly fast: boolean
    readonly onItemChanged: () => void
}

/** One saved playlist or album: its songs, what stands for each in Plex, and the playlist there. */
export default function PlexPlaylist(props: Props) {
    const { playlist, item, labels, fast, onItemChanged } = props;
    const { id, type, tracks, image, title } = playlist;
    const source = sourceOfLoaded(playlist);
    const { matches, asked, loading, loadError, load, cancel, pick, saving: savingPick } = usePlaylistMatches(playlist, fast);
    const { notLoaded, missing, toReview } = useMemo(() => sortOut(tracks, matches), [matches, tracks]);
    const { items, titles } = useMemo(() => plexItems(tracks, matches), [matches, tracks]);
    const { data: lastSyncs } = usePolled<LastSyncs>('/api/saved-items/last-sync');

    const [dialog, setDialog] = useState<'links' | 'missing' | 'rename' | 'review' | 'settings'>();
    const onClose = useCallback(() => setDialog(undefined), []);
    const onLinks = useCallback(() => setDialog('links'), []);
    const onViewMissing = useCallback(() => setDialog('missing'), []);
    const onRename = useCallback(() => setDialog('rename'), []);
    const onReview = useCallback(() => setDialog('review'), []);
    const onSettings = useCallback(() => setDialog('settings'), []);
    const onItemSaved = useCallback(() => {
        setDialog(undefined);
        onItemChanged();
    }, [onItemChanged]);

    const loadAnew = useCallback((searchAgain: boolean) => {
        // The missing songs' window hides itself without songs, and must not come back with new ones
        setDialog(undefined);
        load(searchAgain);
    }, [load]);
    const onReload = useCallback(() => loadAnew(false), [loadAnew]);
    const onSearchAgain = useCallback(() => loadAnew(true), [loadAnew]);

    const [inPlex, setInPlex] = useState<GetPlexPlaylistIdResponse>();
    const [saving, setSaving] = useState(false);
    const [refused, setRefused] = useState<{ title: string; songs: string }>();
    const url = `/api/playlists/${encodeURIComponent(id)}`;
    useEffect(() => {
        const controller = new AbortController();
        // One that was never sent answers 404
        errorBoundary(async () => {
            const { data } = await axios.get<GetPlexPlaylistIdResponse>(url, { signal: controller.signal });
            setInPlex(data);
        }, (error: unknown) => {
            if (!axios.isCancel(error))
                setInPlex(undefined);
        }, true);

        return () => controller.abort();
        // By name too: before its first sync an item takes over a playlist of its name
    }, [url, item.title]);

    const onSave = useCallback(() => {
        setSaving(true);
        setRefused(undefined);
        errorBoundary(async () => {
            const playlistData = { type, id, name: item.title, thumb: image, items };
            const { data } = inPlex
                ? await axios.put<SavePlexPlaylistResponse>(url, playlistData)
                : await axios.post<SavePlexPlaylistResponse>('/api/playlists', playlistData);
            const saved = inPlex ? 'Playlist updated' : 'Playlist created';
            setInPlex(data);
            if (data.refused.length === 0)
                enqueueSnackbar(saved);
            else
                setRefused({ title: `${saved}, but Plex refused ${songCount(data.refused.length)}`, songs: refusedTitles(data.refused, titles) });
        }, (error: unknown) => {
            // Deleted in Plex since: the next click makes it again
            if (axios.isAxiosError(error) && error.response?.status === 404)
                setInPlex(undefined);
        }).finally(() => setSaving(false));
    }, [id, image, inPlex, item.title, items, titles, type, url]);

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: { xs: 2, md: 3 } }}>
            <PlaylistHeader
                item={item}
                source={{ title, image, songs: tracks.length }}
                lastSync={lastSyncs?.[id]}
                known={!!lastSyncs}
                inPlex={inPlex}
                ready={!loading && !savingPick && notLoaded.length === 0 && items.length > 0}
                saving={saving}
                canSearch={!loading}
                onSave={onSave}
                onRename={onRename}
                onSettings={onSettings}
                onSearchAgain={onSearchAgain} />
            <PlaylistMessages
                album={type === 'spotify-album'}
                counts={{ songs: tracks.length, asked: tracks.filter(track => asked.has(track.id)).length, notLoaded: notLoaded.length, missing: missing.length, toReview: toReview.length }}
                loading={loading}
                loadError={loadError}
                firstTracks={playlist.type === 'spotify-playlist' ? playlist.first_tracks : undefined}
                refused={refused}
                onCancel={cancel}
                onReload={onReload}
                onViewMissing={onViewMissing}
                onReview={onReview}
                onLinks={onLinks} />
            <SongList tracks={tracks} source={source} matches={matches} loading={loading} asked={asked} onPick={pick} />

            {dialog === 'links' && <LinksDialog onClose={onClose} />}
            {dialog === 'missing' && missing.length > 0 && <MissingSongsDialog tracks={missing} playlist={playlist} onPick={pick} onClose={onClose} />}
            {dialog === 'rename' && <RenameDialog item={item} sourceName={SOURCE_NAMES[cardSource(item)]} onClose={onClose} onSaved={onItemSaved} />}
            {dialog === 'review' && <ReviewDialog tracks={toReview} source={source} matches={matches} onPick={pick} onClose={onClose} />}
            {dialog === 'settings' && <ItemSettingsDialog items={[item]} labels={labels} onClose={onClose} onSaved={onItemSaved} />}
        </Box>
    );
}
