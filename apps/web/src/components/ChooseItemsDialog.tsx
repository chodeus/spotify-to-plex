import { errorBoundary } from "@/helpers/errors/errorBoundary";
import { getErrorMessage } from "@/helpers/errors/getErrorMessage";
import { DEFAULT_SYNC_DAYS } from "@/helpers/itemSettings";
import type { GetSpotifyUserResponse } from "@/pages/api/spotify/users";
import type { GetSpotifyAlbum } from "@spotify-to-plex/shared-types/spotify/GetSpotifyAlbum";
import type { GetSpotifyPlaylist } from "@spotify-to-plex/shared-types/spotify/GetSpotifyPlaylist";
import { Add } from "@mui/icons-material";
import { Alert, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogContent, FormControlLabel, TextField, Typography } from "@mui/material";
import axios from "axios";
import { enqueueSnackbar } from "notistack";
import { type ChangeEvent, type MouseEvent, useCallback, useEffect, useState } from "react";
import DialogHeading from "./DialogHeading";
import Pager from "./Pager";

type Props = {
    readonly user: GetSpotifyUserResponse
    readonly type: 'albums' | 'playlists'
    readonly onClose: () => void
    /** After each item that was added */
    readonly onAdded: () => void
}

type Item = GetSpotifyAlbum | GetSpotifyPlaylist;

const PAGE_SIZE = 8;

/** The playlists or albums saved in a Spotify account, each with a button that adds it. */
export default function ChooseItemsDialog({ user, type, onClose, onAdded }: Props) {
    const { id: userId, label = '' } = user;
    const [items, setItems] = useState<Item[]>();
    const [problem, setProblem] = useState<string>();
    const [group, setGroup] = useState(label);
    const [sync, setSync] = useState(true);
    const [adding, setAdding] = useState<string[]>([]);
    const [page, setPage] = useState(1);

    const onGroupChange = useCallback((e: ChangeEvent<HTMLInputElement>) => setGroup(e.target.value), []);
    const onSyncChange = useCallback((e: ChangeEvent<HTMLInputElement>) => setSync(e.target.checked), []);

    useEffect(() => {
        const controller = new AbortController();
        errorBoundary(async () => {
            const { data } = await axios.get<Item[]>(`/api/spotify/users/${encodeURIComponent(userId)}/items`, { params: { type }, signal: controller.signal });
            setItems(data);
        }, (error: unknown) => {
            if (!axios.isCancel(error))
                setProblem(getErrorMessage(error));
        }, true);

        return () => controller.abort();
    }, [type, userId]);

    const onAddClick = useCallback((e: MouseEvent<HTMLElement>) => {
        const { id } = e.currentTarget.dataset;
        const item = items?.find(other => other.id === id);
        if (!item)
            return;

        setAdding(current => [...current, item.id]);
        errorBoundary(async () => {
            const search = `spotify:${type === 'albums' ? 'album' : 'playlist'}:${item.id}`;
            await axios.post('/api/saved-items', { search, user_id: userId, label: group.trim(), sync });
            enqueueSnackbar(`Added ${item.title}`);
            onAdded();
            setItems(current => current?.map(other => other.id === item.id ? { ...other, added: true } : other));
        }).finally(() => setAdding(current => current.filter(other => other !== item.id)));
    }, [group, items, onAdded, sync, type, userId]);

    return (
        <Dialog open fullWidth onClose={onClose}>
            <DialogHeading onClose={onClose}>{`Add ${type} from Spotify`}</DialogHeading>
            <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, overflowWrap: 'anywhere' }}>
                {!!problem && <Alert severity="error">{problem}</Alert>}
                {!items && !problem && <CircularProgress sx={{ mx: 'auto', my: 4 }} />}
                {items?.length === 0 && <Typography color="textSecondary">{`No ${type} are saved in this Spotify account.`}</Typography>}
                {!!items && items.length > 0 &&
                    <>
                        <Typography color="textSecondary">{`All ${type} saved in this Spotify account.`}</Typography>
                        <TextField label="Group" helperText="Everything you add here goes in this group." value={group} onChange={onGroupChange} slotProps={{ inputLabel: { shrink: true } }} sx={{ maxWidth: 300 }} />
                        <FormControlLabel control={<Checkbox checked={sync} onChange={onSyncChange} />} label={`Keep them in sync, every ${DEFAULT_SYNC_DAYS} days`} />
                        <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none', borderTop: 1, borderColor: 'divider' }}>
                            {items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(({ id, title, image, added, private: isPrivate }) => (
                                <Box component="li" key={id} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minHeight: 64, py: 0.75, borderBottom: 1, borderColor: 'divider' }}>
                                    <Box component={image ? 'img' : 'span'} src={image || undefined} alt={image ? '' : undefined} sx={{ width: 48, height: 48, flex: 'none', borderRadius: 0.5, objectFit: 'cover', bgcolor: '#2b2b2b' }} />
                                    <Box sx={{ flex: 1, minWidth: 0 }}>
                                        {title}
                                        {!!isPrivate && <Chip size="small" variant="outlined" label="Private" sx={{ ml: 1 }} />}
                                    </Box>
                                    {added ?
                                        <Chip variant="outlined" color="success" label="Added" /> :
                                        <Button
                                            data-id={id}
                                            aria-label={`Add ${title}`}
                                            loading={adding.includes(id)}
                                            loadingPosition="start"
                                            startIcon={<Add />}
                                            onClick={onAddClick}
                                            sx={{ flex: 'none' }}>Add</Button>
                                    }
                                </Box>
                            ))}
                        </Box>
                        <Pager page={page} pages={Math.ceil(items.length / PAGE_SIZE)} onPage={setPage} />
                    </>
                }
            </DialogContent>
        </Dialog>
    );
}
