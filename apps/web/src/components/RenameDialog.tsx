import { errorBoundary } from "@/helpers/errors/errorBoundary";
import { plexTargetOf } from "@spotify-to-plex/shared-types/spotify/PlexTargets";
import type { SavedItem } from "@spotify-to-plex/shared-types/spotify/SavedItem";
import { Box, Button, Dialog, DialogActions, DialogContent, TextField } from "@mui/material";
import axios from "axios";
import { enqueueSnackbar } from "notistack";
import { type ChangeEvent, type FormEvent, useCallback, useState } from "react";
import DialogHeading from "./DialogHeading";

type Props = {
    readonly item: SavedItem
    /** The service the playlist comes from, by name */
    readonly sourceName: string
    readonly onClose: () => void
    readonly onSaved: () => void
}

/** When Plex gets the new name: the sync of an album writes no playlist, and only the sync writes a collection. */
function whenRenamed(item: SavedItem) {
    if (item.type === 'spotify-album')
        return 'Plex gets the name when you create or update the playlist on this page.';

    return plexTargetOf(item) === 'collection' ? 'The collection in Plex gets the name with the next sync.' : 'Plex gets the name with the next update or sync.';
}

/** Asks for the name that a playlist has in Plex. */
export default function RenameDialog(props: Props) {
    const { item, sourceName, onClose, onSaved } = props;
    const { id, title } = item;
    const [name, setName] = useState(title);
    const [saving, setSaving] = useState(false);
    const onNameChange = useCallback((e: ChangeEvent<HTMLInputElement>) => setName(e.target.value), []);

    const onSubmit = useCallback((e: FormEvent) => {
        e.preventDefault();
        setSaving(true);
        errorBoundary(async () => {
            await axios.put('/api/saved-items', { ids: [id], title: name.trim() });
            enqueueSnackbar('Name saved');
            onSaved();
        }, () => setSaving(false));
    }, [id, name, onSaved]);

    return (
        <Dialog open fullWidth onClose={onClose}>
            <DialogHeading onClose={onClose}>Name in Plex</DialogHeading>
            <Box component="form" onSubmit={onSubmit} sx={{ display: 'contents' }}>
                <DialogContent>
                    <TextField
                        autoFocus
                        fullWidth
                        label="Playlist name"
                        helperText={`${whenRenamed(item)} The name on ${sourceName} stays the same.`}
                        value={name}
                        onChange={onNameChange}
                        slotProps={{ inputLabel: { shrink: true } }}
                        sx={{ mt: 1 }} />
                </DialogContent>
                <DialogActions sx={{ justifyContent: 'flex-start', px: 3, pb: 2.5 }}>
                    <Button type="submit" variant="contained" loading={saving} disabled={!name.trim()}>Save</Button>
                    <Button onClick={onClose}>Cancel</Button>
                </DialogActions>
            </Box>
        </Dialog>
    );
}
