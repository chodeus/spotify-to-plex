 
import { errorBoundary } from "@/helpers/errors/errorBoundary";
import { filterUnique } from "@spotify-to-plex/shared-utils/array/filterUnique";
// MIGRATED: Updated to use shared utils package
import { SavedItem } from "@spotify-to-plex/shared-types/spotify/SavedItem";
// MIGRATED: Updated to use shared types package
import { Add, Tune } from "@mui/icons-material";
import { Alert, Box, Button, CircularProgress, Paper, Typography } from "@mui/material";
import axios from "axios";
import Link from "next/link";
import Router, { useRouter } from "next/router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { cardSource, groupByLabel, sourceCounts } from "@/helpers/playlistCard";
import { emptySelection, nextSelection, type SelectionState } from "@/hooks/listSelection";
import { usePolled } from "@/hooks/usePolled";
import type { LastSyncs } from "@/pages/api/saved-items/last-sync";
import AddPlaylist from "./AddPlaylist";
import ItemSettingsDialog from "./ItemSettingsDialog";
import PlaylistCard from "./PlaylistCard";
import SourceChip, { type CardSource } from "./SourceChip";

export default function ManagePlaylists() {
    const [loading, setLoading] = useState(true)
    const [items, setItems] = useState<SavedItem[]>([])
    const [failed, setFailed] = useState(false)

    // Load data
    const loadSavedItems = useCallback((onError?: () => void) => errorBoundary(async () => {
        const result = await axios.get<SavedItem[]>(`/api/saved-items`)
        setItems(result.data)
        setFailed(false)
        setLoading(false)
    }, onError, !!onError), [])
    const reloadSavedItems = useCallback(() => { loadSavedItems() }, [loadSavedItems])

    useEffect(() => {
        // Said in the page: an empty list would mean that nothing is saved
        loadSavedItems(() => setFailed(true))
    }, [loadSavedItems])

    const labels = useMemo(() => {
        return items
            .map(item => item.label || "")
            .filter(item => !!item)
            .filter(filterUnique)
            .sort((a, b) => a.localeCompare(b))
    }, [items])

    // The items of one source, or all
    const { data: lastSyncs } = usePolled<LastSyncs>('/api/saved-items/last-sync');
    // In the address, so that the Sources page can link to one source's items: /?source=applemusic, and to the add box: /?add
    const router = useRouter();
    const { source: picked, add } = router.query;
    const onPick = useCallback((source?: CardSource) => { router.replace({ pathname: '/', query: source ? { source } : {} }, undefined, { shallow: true, scroll: false }) }, [router]);
    const sources = useMemo(() => sourceCounts(items), [items]);
    // Its last item may be gone since it was picked
    const shownSource = sources.find(({ source }) => source === picked)?.source;
    const groups = useMemo(() => groupByLabel(shownSource ? items.filter(item => cardSource(item) === shownSource) : items), [items, shownSource]);

    const onAdded = useCallback((added: SavedItem[]) => {
        setItems(added);
        // The filter may hide the new item. Not after the page was left: this would lead back to it
        if (Router.pathname === '/')
            onPick();
    }, [onPick]);

    const visibleIds = useMemo(() => groups.flatMap(([, groupItems]) => groupItems.map(item => item.id)), [groups]);

    // Selecting several; undefined while none are being selected
    const [selecting, setSelecting] = useState<SelectionState>();
    const selectedItems = useMemo(() => items.filter(item => selecting?.selection.has(item.id)), [items, selecting]);
    const onStartSelecting = useCallback(() => setSelecting(emptySelection), []);
    const onStopSelecting = useCallback(() => setSelecting(undefined), []);
    const onSelect = useCallback((id: string, shiftKey: boolean) => setSelecting(state => state && nextSelection(state, { id, shiftKey, orderedIds: visibleIds })), [visibleIds]);

    // Settings, of one or of the selected items
    const [settingsFor, setSettingsFor] = useState<SavedItem[]>([]);
    const onSettings = useCallback((item: SavedItem) => setSettingsFor([item]), []);
    const onSelectedSettings = useCallback(() => setSettingsFor(selectedItems), [selectedItems]);
    const onCloseSettings = useCallback(() => setSettingsFor([]), []);
    const onSettingsSaved = useCallback(() => {
        setSettingsFor([]);
        setSelecting(undefined);
        reloadSavedItems();
    }, [reloadSavedItems]);

    if (failed)
        return (
            <>
                <Typography variant="h1" sx={{ mb: 3 }}>Playlists</Typography>
                <Alert severity="error" action={<Button color="inherit" size="small" onClick={reloadSavedItems}>Reload list</Button>}>
                    The list could not be loaded
                </Alert>
            </>
        );

    return (
        <>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '16px 40px', mb: 3 }}>
                <Typography variant="h1">Playlists</Typography>
                {!loading && <AddPlaylist onAdded={onAdded} autoFocus={add !== undefined} />}
            </Box>
            {!!loading && <Box sx={{ textAlign: 'center', p: 2 }}><CircularProgress /></Box>}
            {!loading && items.length === 0 &&
                <Paper elevation={0} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1.5, px: 3, py: 7, bgcolor: 'action.hover', border: 1, borderColor: 'divider', textAlign: 'center' }}>
                    <Typography variant="h5" component="h2">No playlists yet</Typography>
                    <Typography sx={{ maxWidth: 520, color: 'text.secondary' }}>
                        Paste a link from Spotify, ListenBrainz or Apple Music in the box above, or connect Spotify to pick from your own playlists.
                    </Typography>
                    <Button component={Link} href="/sources" startIcon={<Add />}>Connect Spotify</Button>
                </Paper>
            }
            {items.length > 0 &&
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    {selecting ?
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, position: 'sticky', top: 8, zIndex: 1, p: '8px 8px 8px 18px', bgcolor: '#2e270f', border: '1px solid #6b5514', borderRadius: 2 }}>
                            <Box sx={{ mr: 'auto' }}>{selectedItems.length === 0 ? 'Click the ones to change' : `${selectedItems.length} selected`}</Box>
                            <Button variant="contained" startIcon={<Tune />} disabled={selectedItems.length === 0} onClick={onSelectedSettings}>Settings</Button>
                            <Button onClick={onStopSelecting}>Cancel</Button>
                        </Box> :
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5 }}>
                            {sources.length > 1 &&
                                <Box role="group" aria-label="Show" sx={{ display: 'flex', gap: 1, maxWidth: '100%', overflowX: 'auto' }}>
                                    <SourceChip count={items.length} active={!shownSource} onPick={onPick} />
                                    {sources.map(({ source, count }) => <SourceChip key={source} source={source} count={count} active={source === shownSource} onPick={onPick} />)}
                                </Box>
                            }
                            <Button onClick={onStartSelecting} sx={{ ml: 'auto' }}>Select several</Button>
                        </Box>
                    }
                    {groups.map(([label, groupItems]) => (
                        <Box component="section" key={label}>
                            <Typography component="h2" sx={{ mb: 1.5, fontSize: 17, fontWeight: 500 }}>{label}</Typography>
                            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))', gap: 1.5 }}>
                                {groupItems.map(item => (
                                    <PlaylistCard
                                        key={item.id}
                                        item={item}
                                        lastSync={lastSyncs?.[item.id]}
                                        known={!!lastSyncs}
                                        selected={selecting?.selection.has(item.id)}
                                        onSelect={onSelect}
                                        onSettings={onSettings}
                                        onRemoved={reloadSavedItems} />
                                ))}
                            </Box>
                        </Box>
                    ))}
                </Box>
            }

            {settingsFor.length > 0 && <ItemSettingsDialog items={settingsFor} labels={labels} onClose={onCloseSettings} onSaved={onSettingsSaved} />}
        </>
    );
}
