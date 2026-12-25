import { removeItem } from "@/helpers/removeItem";
import type { SavedItem } from "@spotify-to-plex/shared-types/spotify/SavedItem";
import { spotifyLinkParts } from "@spotify-to-plex/shared-utils/spotify/spotifyLink";
import { Alert, AlertTitle, Box, Button } from "@mui/material";
import { useCallback } from "react";

type Props = {
    readonly error: string
    /** Undefined when it is not saved in the app, or when that is not known */
    readonly item?: SavedItem
    readonly onRetry: () => void
    readonly onRemoved: () => void
}

/** Why a playlist's page has no songs, and what can be done about it. */
export default function SongsNotLoaded({ error, item, onRetry, onRemoved }: Props) {
    const spotify = item && spotifyLinkParts(item.uri);
    const onRemove = useCallback(() => {
        if (item)
            removeItem(item, onRemoved);
    }, [item, onRemoved]);

    return (
        <Alert severity="error" sx={{ '& .MuiAlert-message': { flex: 1, minWidth: 0, overflowWrap: 'anywhere' } }}>
            <AlertTitle>{item ? `The songs of “${item.title}” could not be loaded` : 'The songs could not be loaded'}</AlertTitle>
            {error}
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1.5, '& .MuiButton-root': { minHeight: 44, px: 2 } }}>
                <Button color="inherit" variant="outlined" onClick={onRetry}>Try again</Button>
                {!!spotify && <Button component="a" color="inherit" variant="outlined" href={`https://open.spotify.com/${spotify.kind}/${spotify.id}`} target="_blank" rel="noopener noreferrer">Open in Spotify</Button>}
                {!!item && <Button color="error" onClick={onRemove}>Remove</Button>}
            </Box>
        </Alert>
    );
}
