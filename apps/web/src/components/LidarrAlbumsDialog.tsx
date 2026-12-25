import { type AlbumToSend, type LidarrAnswer, sendToLidarr } from "@/helpers/sendToLidarr";
import { Alert, Box, Button, Chip, Dialog, DialogContent, Typography } from "@mui/material";
import { useCallback, useState } from "react";
import DialogHeading from "./DialogHeading";

/** One album, with the button that sends it and what came of that. */
function AlbumRow({ album }: { readonly album: AlbumToSend }) {
    const { album_name, artist_name } = album;
    const [sending, setSending] = useState(false);
    const [outcome, setOutcome] = useState<LidarrAnswer>();
    const onSend = useCallback(() => {
        setSending(true);
        setOutcome(undefined);
        sendToLidarr(album)
            .then(setOutcome)
            .finally(() => setSending(false));
    }, [album]);

    return (
        <Box component="li" sx={{ py: 1, borderBottom: 1, borderColor: 'divider' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minHeight: 44 }}>
                <Box sx={{ flex: 1, minWidth: 0, lineHeight: 1.35 }}>
                    {album_name}
                    <Box sx={{ color: 'text.secondary', fontSize: 14 }}>{artist_name}</Box>
                </Box>
                {!!outcome && <Chip variant="outlined" color={outcome.success ? 'success' : 'error'} label={outcome.success ? 'Sent' : 'Not sent'} sx={{ color: outcome.success ? 'success.light' : 'error.light' }} />}
                {!outcome?.success && <Button color="inherit" aria-label={`${outcome ? 'Try again to send' : 'Send'} ${album_name} by ${artist_name}`} loading={sending} loadingPosition="start" onClick={onSend} sx={{ flex: 'none', minHeight: 44 }}>{outcome ? 'Try again' : sending ? 'Sending' : 'Send'}</Button>}
            </Box>
            {!!outcome && <Alert severity={outcome.success ? 'success' : 'error'} sx={{ mt: 1 }}>{outcome.message}</Alert>}
        </Box>
    );
}

type Props = {
    readonly albums: AlbumToSend[]
    readonly onClose: () => void
}

/** The albums of the songs that were not found, each to send to Lidarr. */
export default function LidarrAlbumsDialog({ albums, onClose }: Props) {
    return (
        <Dialog open fullWidth onClose={onClose}>
            <DialogHeading onClose={onClose}>
                Send albums to Lidarr
            </DialogHeading>
            <DialogContent sx={{ overflowWrap: 'anywhere' }}>
                <Typography color="textSecondary" sx={{ mb: 2 }}>
                    Pick the albums that Lidarr should download.
                </Typography>
                <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none', borderTop: 1, borderColor: 'divider' }}>
                    {albums.map(album => <AlbumRow key={`${album.spotify_album_id}|${album.artist_name}|${album.album_name}`} album={album} />)}
                </Box>
            </DialogContent>
        </Dialog>
    );
}
