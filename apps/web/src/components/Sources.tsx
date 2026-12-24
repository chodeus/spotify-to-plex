import { type CardStatus, cardSource, sourceStatus } from "@/helpers/playlistCard";
import { usePolled } from "@/hooks/usePolled";
import type { LastSyncs } from "@/pages/api/saved-items/last-sync";
import type { SavedItem } from "@spotify-to-plex/shared-types/spotify/SavedItem";
import type { Source } from "@spotify-to-plex/shared-utils/sources/sourceLinks";
import { Add } from "@mui/icons-material";
import { Box, Button } from "@mui/material";
import Link from "next/link";
import SourceCard from "./SourceCard";
import SpotifyAccounts from "./SpotifyAccounts";

const BY_LINK: { source: Source; about: string }[] = [
    { source: 'listenbrainz', about: 'Public playlists by link. No account or key needed. Weekly Exploration and the like get a new link each time, so paste the new one.' },
    { source: 'applemusic', about: 'Public playlists by link. No Apple account needed. The free public page lists only the first tracks of a long playlist, 300 at present, so only those sync.' }
];
const UNREAD: CardStatus = { kind: 'error', text: 'Your playlists could not be read' };

const addToSpotify = (
    <Button component={Link} href="/?add" variant="contained" startIcon={<Add />}>
        Add a playlist or album
    </Button>
);

/** Every service that playlists come from, with what was added from each. */
export default function Sources() {
    const { data: items, failed, reload } = usePolled<SavedItem[]>('/api/saved-items');
    const { data: lastSyncs } = usePolled<LastSyncs>('/api/saved-items/last-sync');

    const added = (source: Source) => items?.filter(item => cardSource(item) === source);
    const status = (source: Source) => {
        const from = added(source);
        if (from)
            return sourceStatus(from, lastSyncs, new Date());

        return failed ? UNREAD : undefined;
    };

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <SourceCard source="spotify" status={status('spotify')} about="Playlists and albums by link. Connect an account to also sync what you save, like and play there." action={addToSpotify}>
                <SpotifyAccounts onAdded={reload} />
            </SourceCard>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 400px), 1fr))', gap: 3 }}>
                {BY_LINK.map(({ source, about }) => (
                    <SourceCard key={source} source={source} status={status(source)} about={about}>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 'auto' }}>
                            <Button component={Link} href="/?add" variant="contained" startIcon={<Add />}>Add a playlist</Button>
                            {!!added(source)?.length && <Button component={Link} href={`/?source=${source}`}>Show playlists</Button>}
                        </Box>
                    </SourceCard>
                ))}
            </Box>
        </Box>
    );
}
