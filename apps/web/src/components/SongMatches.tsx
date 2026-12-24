import { songFor, songPicture } from "@/helpers/playlistSongs";
import type { SongMatch } from "@/helpers/plex/withManualPick";
import type { PlexTrack } from "@spotify-to-plex/plex-music-search/types/PlexTrack";
import { Box, Radio, Typography } from "@mui/material";
import { type MouseEvent, useCallback, useId } from "react";
import Cover from "./Cover";

type Props = {
    readonly match: SongMatch
    readonly onPick: (song: PlexTrack) => void
}

/** The songs in Plex that matched one song, to pick the right one. */
export default function SongMatches({ match, onPick }: Props) {
    const id = useId();
    const current = songFor(match)?.id;
    // A click and not a change: the best match is set already, and a click on it says that it is right
    const onClick = useCallback((e: MouseEvent<HTMLElement>) => {
        const song = match.result.find(item => item.id === e.currentTarget.dataset.song);
        if (song)
            onPick(song);
    }, [match, onPick]);

    return (
        <Box role="radiogroup" aria-labelledby={id} sx={{ display: 'flex', flexDirection: 'column', gap: 0.25, pl: { xs: 1, md: 3.5 }, pr: 2, pb: 1.75 }}>
            <Typography id={id} sx={{ pl: 1.5, fontSize: 14, color: 'text.secondary' }}>Pick the right one</Typography>
            {match.result.map(song => (
                <Box component="label" key={song.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0, cursor: 'pointer' }}>
                    <Radio name={id} checked={song.id === current} slotProps={{ input: { 'data-song': song.id, onClick } as object }} />
                    <Cover src={songPicture(song)} size={40} />
                    <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                        <Typography sx={{ fontSize: 16 }}>{song.title}</Typography>
                        <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>{[song.artist.title, song.album?.title].filter(Boolean).join(' · ')}</Typography>
                    </Box>
                </Box>
            ))}
        </Box>
    );
}
