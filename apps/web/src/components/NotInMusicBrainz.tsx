import { unmappedSummary } from "@/helpers/unmappedAlbums";
import { usePolled } from "@/hooks/usePolled";
import type { UnmappedAlbum } from "@spotify-to-plex/shared-types/lidarr/UnmappedAlbum";
import { Button, Paper, Typography } from "@mui/material";
import Link from "next/link";

/** The Sync page's way to the albums that Lidarr cannot add. */
export default function NotInMusicBrainz() {
    const { data, failed } = usePolled<UnmappedAlbum[]>('/api/lidarr/unmapped');
    const text = failed ? 'The list could not be read.' : data ? unmappedSummary(data, Date.now()) : 'Reading the list…';

    return (
        <Paper variant="outlined" component="section" sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1, p: '16px 20px' }}>
            <Typography component="h2" sx={{ fontSize: 18, fontWeight: 500 }}>Not in MusicBrainz</Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>{text}</Typography>
            <Button component={Link} href="/sync/musicbrainz">Show the albums</Button>
        </Paper>
    );
}
