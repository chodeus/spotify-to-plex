import { type Matches, searchTracks } from "@/helpers/playlistSongs";
import type { PlexTrack } from "@spotify-to-plex/plex-music-search/types/PlexTrack";
import type { Track } from "@spotify-to-plex/shared-types/spotify/Track";
import type { Source } from "@spotify-to-plex/shared-utils/sources/sourceLinks";
import { Close } from "@mui/icons-material";
import { Box, IconButton, Paper, TextField } from "@mui/material";
import { type ChangeEvent, useCallback, useMemo, useState } from "react";
import Pager from "./Pager";
import SongRow from "./SongRow";

const PAGE = 30;

type Props = {
    readonly tracks: Track[]
    readonly source: Source
    readonly matches: Matches
    readonly loading: boolean
    /** The songs that Plex was asked for */
    readonly asked: ReadonlySet<string>
    readonly onPick: (track: Track, song: PlexTrack) => void
}

/** The playlist's songs, a page at a time, with a search over all of them. */
export default function SongList(props: Props) {
    const { tracks, source, matches, loading, asked, onPick } = props;
    const [query, setQuery] = useState('');
    const [wanted, setWanted] = useState(1);
    const onQueryChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
        setQuery(e.target.value);
        setWanted(1);
    }, []);
    const onClear = useCallback(() => {
        setQuery('');
        setWanted(1);
    }, []);

    const shown = useMemo(() => searchTracks(tracks, matches, query), [matches, query, tracks]);
    const pages = Math.ceil(shown.length / PAGE);
    // The results can shrink under the page while songs are being matched
    const page = Math.min(wanted, Math.max(pages, 1));
    const start = (page - 1) * PAGE;
    const none = tracks.length === 0 ? 'No songs' : 'No songs match';
    const range = shown.length === 0 ? none : `Songs ${start + 1} to ${Math.min(start + PAGE, shown.length)} of ${shown.length}`;

    return (
        <Paper component="section" variant="outlined" aria-label="Songs">
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px 16px', py: 1.5, pl: 2, pr: 1, minHeight: 68, boxSizing: 'border-box' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flex: '0 1 330px' }}>
                    <TextField size="small" fullWidth placeholder="Search this playlist" value={query} onChange={onQueryChange} slotProps={{ htmlInput: { 'aria-label': 'Search this playlist' } }} />
                    {!!query && <IconButton aria-label="Clear search" onClick={onClear}><Close /></IconButton>}
                </Box>
                {pages > 1 ?
                    <Pager page={page} pages={pages} onPage={setWanted} label={range} /> :
                    <Box role="status" sx={{ pr: 1, color: 'text.secondary' }}>{range}</Box>
                }
            </Box>
            <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
                {shown.slice(start, start + PAGE).map(track => (
                    // By its place in the playlist, not in the results: an open row stays open when the search changes
                    <SongRow key={`${track.id}#${tracks.indexOf(track)}`} track={track} source={source} match={matches.get(track.id)} loading={!!loading && !asked.has(track.id)} onPick={onPick} />
                ))}
            </Box>
        </Paper>
    );
}
