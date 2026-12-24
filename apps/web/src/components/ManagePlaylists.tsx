 
import { errorBoundary } from "@/helpers/errors/errorBoundary";
import { filterUnique } from "@spotify-to-plex/shared-utils/array/filterUnique";
// MIGRATED: Updated to use shared utils package
import { SavedItem } from "@spotify-to-plex/shared-types/spotify/SavedItem";
// MIGRATED: Updated to use shared types package
import { Add } from "@mui/icons-material";
import { Alert, Box, Button, CircularProgress, Paper, Typography } from "@mui/material";
import Grid from '@mui/material/Grid';
import axios from "axios";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { clearListSelection, useListSelection } from "@/hooks/useListSelection";
import AddPlaylist from "./AddPlaylist";
import ItemSettingsDialog from "./ItemSettingsDialog";
import ManagePlaylistItem from "./ManagePlaylistItem";

export default function ManagePlaylists() {
    const [loading, setLoading] = useState(true)
    const [items, setItems] = useState<SavedItem[]>([])
    const [failed, setFailed] = useState(false)
    const selectedItems = useListSelection()

    ///////////////////////////////
    // Load data
    ///////////////////////////////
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

    const groupedItems = useMemo(() => {
        // Sort labels alphabetically but keep "Uncategorized" at the beginning
        const sortedLabels = Array.from(new Set(items.map(item => item.label || "Uncategorized")))
            .sort((a, b) => {
                if (a === "Uncategorized") return -1;

                if (b === "Uncategorized") return 1;

                return a.localeCompare(b);
            });

        const groups: Record<string, SavedItem[]> = {};

        sortedLabels.forEach(label => {
            groups[label] = [];
        });

        items.forEach(item => {
            const label = item?.label || "Uncategorized";
            if (groups[label]) {
                groups[label].push(item);
            }
        });

        return groups;
    }, [items]);

    const orderedIds = useMemo(() => {
        const ids: string[] = [];
        Object.entries(groupedItems).forEach(([_, groupItems]) => {
            groupItems.forEach(item => {
                ids.push(item.id);
            });
        });

        return ids;
    }, [groupedItems]);

    //////////////////////////////////
    // Selecting multiple
    //////////////////////////////////
    const [editMultipleItems, setEditMultipleItems] = useState<SavedItem[]>([])
    const onEditSettingsClick = useCallback(() => {
        setEditMultipleItems(items.filter(item => selectedItems.has(item.id)))
    }, [items, selectedItems])
    const onCloseMultipleEditItem = useCallback(() => {
        setEditMultipleItems([])
        clearListSelection()
    }, [])
    const onItemsSaved = useCallback(() => {
        onCloseMultipleEditItem()
        reloadSavedItems()
    }, [onCloseMultipleEditItem, reloadSavedItems])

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
                {!loading && <AddPlaylist onAdded={setItems} />}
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
                <>
                    <Box sx={{ display: 'flex', justifyContent: "flex-end", mb: 1 }}>
                        <Button disabled={selectedItems.size === 0} onClick={onEditSettingsClick} size="small" sx={{ height: 30 }} variant="outlined">Edit selected items</Button>
                    </Box>
                    <Paper elevation={0} sx={{ p: 2, mb: 2, bgcolor: 'action.hover' }}>
                        {Object.entries(groupedItems).map(([label, groupItems]) => (
                            <Box key={label} sx={{ mb: 4 }}>
                                <Typography variant="h6" sx={{ mb: 2 }}>{label}</Typography>
                                <Grid container spacing={2}>
                                    {groupItems.map(item => (
                                        <Grid size={{ xs: 6, sm: 4, md: 4, lg: 3 }} key={item.id}>
                                            <ManagePlaylistItem item={item} orderedIds={orderedIds} labels={labels} reloadSavedItems={reloadSavedItems} />
                                        </Grid>
                                    ))}
                                </Grid>
                            </Box>
                        ))}
                    </Paper>
                </>
            }

            {!!(editMultipleItems.length > 0) && <ItemSettingsDialog items={editMultipleItems} labels={labels} onClose={onCloseMultipleEditItem} onSaved={onItemsSaved} />}
        </>
    );
}
