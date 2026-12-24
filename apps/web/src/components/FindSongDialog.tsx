import { errorBoundary } from "@/helpers/errors/errorBoundary";
import { getErrorMessage } from "@/helpers/errors/getErrorMessage";
import type { PlexTrack } from "@spotify-to-plex/plex-music-search/types/PlexTrack";
import { Search } from "@mui/icons-material";
import { Alert, Box, Button, Dialog, DialogContent, TextField, Typography } from "@mui/material";
import axios from "axios";
import { type ChangeEvent, type FormEvent, type MouseEvent, useCallback, useState } from "react";
import DialogHeading from "./DialogHeading";

type Props = {
    readonly title: string
    readonly artist: string
    readonly onClose: () => void
    readonly onPick: (song: PlexTrack) => void
}

/** Searches the Plex library for the song that stands for one of the playlist. */
export default function FindSongDialog({ title, artist, onClose, onPick }: Props) {
    const [query, setQuery] = useState(`${artist} ${title}`.trim());
    const [songs, setSongs] = useState<PlexTrack[]>();
    const [searching, setSearching] = useState(false);
    const [problem, setProblem] = useState('');
    const onQueryChange = useCallback((e: ChangeEvent<HTMLInputElement>) => setQuery(e.target.value), []);

    const onSearch = useCallback((e: FormEvent) => {
        e.preventDefault();
        if (!query.trim())
            return;

        setSearching(true);
        setProblem('');
        errorBoundary(async () => {
            const { data } = await axios.post<PlexTrack[]>('/api/plex/manual-search', { query });
            setSongs(data);
        }, (error: unknown) => {
            setSongs(undefined);
            setProblem(getErrorMessage(error));
        }, true).finally(() => setSearching(false));
    }, [query]);

    const onUse = useCallback((e: MouseEvent<HTMLElement>) => {
        const song = songs?.find(({ id }) => id === e.currentTarget.dataset.id);
        if (song)
            onPick(song);
    }, [onPick, songs]);

    return (
        <Dialog open fullWidth onClose={onClose}>
            <DialogHeading onClose={onClose}>Find the right song</DialogHeading>
            <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, overflowWrap: 'anywhere' }}>
                <Typography color="textSecondary">{`For “${title}”${artist && ` by ${artist}`}. Pick the song in Plex to use.`}</Typography>
                <Box component="form" onSubmit={onSearch} sx={{ display: 'flex', gap: 1 }}>
                    <TextField size="small" fullWidth value={query} onChange={onQueryChange} placeholder="Artist and title" slotProps={{ htmlInput: { 'aria-label': 'Artist and title' } }} />
                    <Button type="submit" variant="contained" startIcon={<Search />} loading={searching} loadingPosition="start" sx={{ flex: 'none' }}>Search</Button>
                </Box>
                {!!problem && <Alert severity="error">{problem}</Alert>}
                {songs?.length === 0 && <Typography role="status" color="textSecondary">
                    Nothing in your library matches this search.
                </Typography>}
                {!!songs && songs.length > 0 &&
                    <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none', borderTop: 1, borderColor: 'divider' }}>
                        {songs.map(({ id, title: name, artist: by, album }) => (
                            <Box component="li" key={id} sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minHeight: 60, py: 0.75, borderBottom: 1, borderColor: 'divider' }}>
                                <img src="/img/plex.png" alt="" width={16} height={16} style={{ flex: 'none' }} />
                                <Box sx={{ flex: 1, minWidth: 0, lineHeight: 1.35 }}>
                                    {name}
                                    <Box sx={{ color: 'text.secondary', fontSize: 14 }}>{[by.title, album?.title].filter(Boolean).join(' · ')}</Box>
                                </Box>
                                <Button color="inherit" data-id={id} aria-label={`Use ${name} by ${by.title}`} onClick={onUse} sx={{ flex: 'none', minHeight: 44 }}>Use this</Button>
                            </Box>
                        ))}
                    </Box>
                }
            </DialogContent>
        </Dialog>
    );
}
