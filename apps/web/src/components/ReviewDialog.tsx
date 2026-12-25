import { type Matches, songCount } from "@/helpers/playlistSongs";
import type { PlexTrack } from "@spotify-to-plex/plex-music-search/types/PlexTrack";
import type { Track } from "@spotify-to-plex/shared-types/spotify/Track";
import type { Source } from "@spotify-to-plex/shared-utils/sources/sourceLinks";
import { Box, Dialog, DialogContent, Typography } from "@mui/material";
import { useState } from "react";
import DialogHeading from "./DialogHeading";
import Pager from "./Pager";
import SongRow from "./SongRow";

const PAGE = 10;

type Props = {
    readonly tracks: Track[]
    readonly source: Source
    readonly matches: Matches
    readonly onPick: (track: Track, song: PlexTrack) => void
    readonly onClose: () => void
}

/** The songs that more than one song in Plex matched, to pick the right one of each. */
export default function ReviewDialog(props: Props) {
    const { tracks: toReview, source, matches, onPick, onClose } = props;
    // Read once, as the dialog opens: a picked song stays in place, so another one can still be picked for it
    const [tracks] = useState(toReview);
    const [page, setPage] = useState(1);

    return (
        <Dialog open fullWidth maxWidth="md" onClose={onClose}>
            <DialogHeading onClose={onClose}>{`${songCount(tracks.length)} to review`}</DialogHeading>
            <DialogContent sx={{ px: { xs: 0, md: 3 } }}>
                <Typography color="textSecondary" sx={{ mb: 2, px: { xs: 3, md: 0 } }}>
                    More than one song in Plex matched {tracks.length === 1 ? 'this one' : 'these'}. Pick the right one: every later sync uses it.
                </Typography>
                <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
                    {tracks.slice((page - 1) * PAGE, page * PAGE).map(track => <SongRow
                        key={track.id}
                        open
                        track={track}
                        source={source}
                        match={matches.get(track.id)}
                        loading={false}
                        onPick={onPick} />)}
                </Box>
                <Pager page={page} pages={Math.ceil(tracks.length / PAGE)} onPage={setPage} />
            </DialogContent>
        </Dialog>
    );
}
