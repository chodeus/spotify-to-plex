import { errorBoundary } from "@/helpers/errors/errorBoundary";
import { getErrorMessage } from "@/helpers/errors/getErrorMessage";
import { DEFAULT_SYNC_DAYS } from "@/helpers/itemSettings";
import type { AddedItemResponse } from "@/pages/api/saved-items";
import type { SavedItem } from "@spotify-to-plex/shared-types/spotify/SavedItem";
import { Add } from "@mui/icons-material";
import { Alert, AlertTitle, Box, Button, Checkbox, FormControlLabel, Link, TextField } from "@mui/material";
import axios from "axios";
import { enqueueSnackbar } from "notistack";
import { type ChangeEvent, type FormEvent, useCallback, useState } from "react";
import LinksDialog from "./LinksDialog";
import SourceLogo from "./SourceLogo";

type Props = {
    readonly onAdded: (items: SavedItem[]) => void
    readonly autoFocus?: boolean
}

type Note = { severity: 'error' | 'warning'; title: string; text: string };

/** The box that adds a playlist or album by its link, with what there is to say about the last one. */
export default function AddPlaylist(props: Props) {
    const { onAdded, autoFocus } = props;
    const [link, setLink] = useState('');
    const [sync, setSync] = useState(true);
    const [adding, setAdding] = useState(false);
    const [note, setNote] = useState<Note>();
    const [linksOpen, setLinksOpen] = useState(false);

    const onLinkChange = useCallback((e: ChangeEvent<HTMLInputElement>) => setLink(e.currentTarget.value), []);
    const onSyncChange = useCallback((e: ChangeEvent<HTMLInputElement>) => setSync(e.currentTarget.checked), []);
    const onOpenLinks = useCallback(() => setLinksOpen(true), []);
    const onCloseLinks = useCallback(() => setLinksOpen(false), []);

    const onSubmit = useCallback((e: FormEvent) => {
        e.preventDefault();
        setAdding(true);
        setNote(undefined);
        errorBoundary(async () => {
            const { data: { items, first_tracks: firstTracks } } = await axios.post<AddedItemResponse>('/api/saved-items', { search: link, sync });
            const title = items[0]?.title ?? 'It';
            onAdded(items);
            setLink('');
            setAdding(false);
            if (firstTracks === undefined)
                enqueueSnackbar(`Added ${title}`);
            else
                setNote({ severity: 'warning', title: `“${title}” was added, but not all of it`, text: `Apple Music's free public page lists only the first ${firstTracks} tracks, so the rest cannot go to Plex.` });
        }, (error: unknown) => {
            setAdding(false);
            setNote({ severity: 'error', title: 'Nothing was added', text: getErrorMessage(error) });
        }, true);
    }, [link, onAdded, sync]);

    return (
        <Box component="form" onSubmit={onSubmit} sx={{ flex: '0 1 520px', minWidth: 0 }}>
            <Box sx={{ display: 'flex', gap: 1 }}>
                <TextField
                    fullWidth
                    size="small"
                    autoFocus={autoFocus}
                    placeholder="Paste a playlist or album link"
                    slotProps={{ htmlInput: { 'aria-label': 'Playlist or album link' } }}
                    disabled={adding}
                    value={link}
                    onChange={onLinkChange} />
                <Button
                    type="submit"
                    variant="contained"
                    startIcon={<Add />}
                    loading={adding}
                    loadingPosition="start"
                    disabled={!link.trim()}
                    sx={{ flex: 'none' }}>Add</Button>
            </Box>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', mt: 1, fontSize: 14, color: 'text.secondary' }}>
                <SourceLogo source="spotify" size={16} named />
                <SourceLogo source="listenbrainz" size={16} named />
                <SourceLogo source="applemusic" size={16} named />
                <Link component="button" type="button" onClick={onOpenLinks}>Which links work?</Link>
            </Box>
            <FormControlLabel control={<Checkbox size="small" checked={sync} onChange={onSyncChange} />} label={`Keep it in sync, every ${DEFAULT_SYNC_DAYS} days`} />
            {!!note &&
                <Alert severity={note.severity} sx={{ mt: 1, '& .MuiAlert-message': { flex: 1 } }}>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 16px' }}>
                        <Box sx={{ flex: '1 1 260px', overflowWrap: 'anywhere' }}>
                            <AlertTitle>{note.title}</AlertTitle>
                            {note.text}
                        </Box>
                        <Button color="inherit" size="small" onClick={onOpenLinks}>See what works</Button>
                    </Box>
                </Alert>
            }
            {!!linksOpen && <LinksDialog onClose={onCloseLinks} />}
        </Box>
    );
}
