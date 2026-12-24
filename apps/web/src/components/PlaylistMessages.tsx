import { songCount } from "@/helpers/playlistSongs";
import { Alert, AlertTitle, Box, Button, LinearProgress, Paper } from "@mui/material";
import { Close } from "@mui/icons-material";
import type { ReactNode } from "react";

type MessageProps = {
    readonly severity: 'error' | 'warning' | 'info' | 'success'
    readonly title: string
    readonly children: ReactNode
    /** short: what the button says on a phone, where the title then stands alone */
    readonly action?: { readonly label: string; readonly short?: string; readonly onClick: () => void }
}

function Message({ severity, title, children, action }: MessageProps) {
    const wide = action?.short ? { display: { xs: 'none', md: 'block' } } : undefined;
    // On a phone, a button beside the whole text would leave the text too little room
    const below = !!action && !action.short;

    return (
        <Alert
            severity={severity}
            action={action ? <Button color="inherit" aria-label={action.label} onClick={action.onClick} sx={{ minHeight: 44 }}><Box component="span" sx={wide}>{action.label}</Box>{!!action.short && <Box component="span" sx={{ display: { md: 'none' } }}>{action.short}</Box>}</Button> : undefined}
            sx={{
                flex: { xs: '1 1 100%', md: '1 1 460px' },
                flexWrap: { xs: below ? 'wrap' : 'nowrap', md: 'nowrap' },
                minWidth: 0,
                boxSizing: 'border-box',
                '& .MuiAlert-message': { flex: { xs: below ? '1 1 calc(100% - 50px)' : 1, md: 1 }, overflowWrap: 'anywhere' },
                '& .MuiAlert-action': { ml: { xs: below ? 4.25 : 'auto', md: 'auto' }, pl: { xs: below ? 0 : 2, md: 2 }, mr: { xs: 0, md: -1 } }
            }}>
            <AlertTitle>{title}</AlertTitle>
            <Box sx={wide}>{children}</Box>
        </Alert>
    );
}

type Props = {
    readonly album: boolean
    /** How many songs there are, and how many of them are in each state */
    readonly counts: { readonly songs: number; readonly asked: number; readonly notLoaded: number; readonly missing: number; readonly toReview: number }
    readonly loading: boolean
    readonly loadError: string
    /** Set when the source lists only the first songs: how many */
    readonly firstTracks?: number
    /** What Plex refused of the last save */
    readonly refused?: { readonly title: string; readonly songs: string }
    readonly onCancel: () => void
    readonly onReload: () => void
    readonly onViewMissing: () => void
    readonly onReview: () => void
    readonly onLinks: () => void
}

type ProgressProps = Pick<Props, 'album' | 'counts' | 'onCancel'>;

function Progress({ album, counts: { songs, asked }, onCancel }: ProgressProps) {
    return (
        <Paper variant="outlined" sx={{ flex: '1 1 100%', px: 2.5, py: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 1.25 }}>
                <Box role="status">
                    <Box sx={{ fontWeight: 500 }}>{album ? 'Looking for the album in Plex' : `Matching songs with Plex: ${asked} of ${songs}`}</Box>
                    <Box sx={{ mt: 0.25, fontSize: 15, color: 'text.secondary' }}>{album ? 'This takes a moment.' : 'Matches are remembered, so the next time is faster.'}</Box>
                </Box>
                <Button color="inherit" startIcon={<Close />} onClick={onCancel} sx={{ flex: 'none', minHeight: 44 }}>Cancel</Button>
            </Box>
            <LinearProgress aria-label="Songs matched" variant={album ? 'indeterminate' : 'determinate'} value={songs === 0 ? 0 : asked / songs * 100} sx={{ height: 8, borderRadius: 1, bgcolor: '#3a3a3a' }} />
        </Paper>
    );
}

function whyMissing(album: boolean, missing: number) {
    if (album)
        return 'Some songs are missing in Plex, or have a different name there.';

    return missing === 1 ? 'It is missing in Plex, or has a different name there.' : 'They are missing in Plex, or have a different name there.';
}

type ResultsProps = Pick<Props, 'album' | 'counts' | 'loadError' | 'onReload' | 'onReview' | 'onViewMissing'>;

/** How the matching went, once it is over. */
function Results({ album, counts: { songs, notLoaded, missing, toReview }, loadError, onReload, onViewMissing, onReview }: ResultsProps) {
    return (
        <>
            {notLoaded > 0 &&
                <Message severity="error" title={`${songCount(notLoaded)} not loaded`} action={{ label: 'Reload', onClick: onReload }}>
                    Loading stopped, or a request failed, before {notLoaded === 1 ? 'this song was' : 'these songs were'} matched. Reload to try again. You cannot save until every song has loaded.{!!loadError && ` First error: ${loadError}`}
                </Message>
            }
            {missing > 0 &&
                <Message severity="error" title={album ? 'Album not found, or not complete' : `${songCount(missing)} not found`} action={{ label: 'View missing songs', short: 'View', onClick: onViewMissing }}>
                    {whyMissing(album, missing)}
                </Message>
            }
            {toReview > 0 &&
                <Message severity="warning" title={`${songCount(toReview)} to review`} action={{ label: 'Review songs', short: 'Review', onClick: onReview }}>
                    More than one song in Plex matched, so the wrong version may be picked.
                </Message>
            }
            {songs > 0 && notLoaded === 0 && missing === 0 &&
                <Message severity="success" title="Every song was found">{songs === 1 ? 'It is' : `All ${songs} songs are`} in your Plex library.</Message>
            }
        </>
    );
}

/** What there is to say about a playlist's songs, above them. */
export default function PlaylistMessages(props: Props) {
    const { album, counts, loading, loadError, firstTracks, refused, onCancel, onReload, onViewMissing, onReview, onLinks } = props;

    return (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: { xs: 1, md: 1.5 } }}>
            {!!loading && <Progress album={album} counts={counts} onCancel={onCancel} />}
            {!!refused && <Message severity="warning" title={refused.title}>{refused.songs}</Message>}
            {!loading && <Results album={album} counts={counts} loadError={loadError} onReload={onReload} onViewMissing={onViewMissing} onReview={onReview} />}
            {!!album &&
                <Message severity="info" title="This is an album">
                    It is probably in Plex already as an album, so you do not need a playlist for it. If you turn on automatic sync, it still shows in the reports without a playlist.
                </Message>
            }
            {!!firstTracks &&
                <Message severity="warning" title={`Apple Music lists only the first ${firstTracks} tracks`} action={{ label: 'Which links work?', onClick: onLinks }}>
                    Its free public page does not list the rest, so they cannot go to Plex. If songs are added at the top, the last ones leave the Plex playlist.
                </Message>
            }
        </Box>
    );
}
