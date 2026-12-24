import type { SlskdOutcome } from "@/helpers/sendToSlskd";
import type { PlexTrack } from "@spotify-to-plex/plex-music-search/types/PlexTrack";
import type { Track } from "@spotify-to-plex/shared-types/spotify/Track";
import { type Source, trackLink } from "@spotify-to-plex/shared-utils/sources/sourceLinks";
import { Close, OpenInNew } from "@mui/icons-material";
import { Box, Button } from "@mui/material";
import { useCallback, useState } from "react";
import Details from "./Details";
import FindSongDialog from "./FindSongDialog";
import Message from "./Message";

type Props = {
    readonly track: Track
    readonly source: Source
    /** Its ids on Tidal: none when Tidal does not have it, undefined when it was not looked up */
    readonly tidal?: readonly string[]
    /** Undefined when SLSKD is off */
    readonly slskd?: { readonly sending: boolean; readonly busy: boolean; readonly outcome?: SlskdOutcome; readonly onSend: (id: string) => void; readonly onStop: (id: string) => void }
    readonly onPick: (track: Track, song: PlexTrack) => void
}

/** One song that was not found in Plex, with the ways to get it. */
export default function MissingSong({ track, source, tidal, slskd, onPick }: Props) {
    const { id, title, artists } = track;
    const link = trackLink(source, id);
    const { sending = false, busy = false, outcome, onSend, onStop } = slskd ?? {};

    const [finding, setFinding] = useState(false);
    const onFind = useCallback(() => setFinding(true), []);
    const onCloseFind = useCallback(() => setFinding(false), []);
    const onPickSong = useCallback((picked: PlexTrack) => {
        setFinding(false);
        onPick(track, picked);
    }, [onPick, track]);
    const onSendClick = useCallback(() => onSend?.(id), [id, onSend]);
    const onStopClick = useCallback(() => onStop?.(id), [id, onStop]);

    return (
        <Box component="li" sx={{ display: 'flex', flexDirection: 'column', gap: 1, py: 1, borderTop: 1, borderColor: 'divider' }}>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '6px 16px' }}>
                <Box sx={{ flex: '1 1 220px', minWidth: 0, lineHeight: 1.35, overflowWrap: 'anywhere' }}>
                    {title}
                    <Box sx={{ color: 'text.secondary', fontSize: 14 }}>{artists.join(', ')}{tidal?.length === 0 && ' · not on Tidal'}</Box>
                </Box>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, '& .MuiButton-root': { minHeight: 44 } }}>
                    <Button color="inherit" aria-label={`Match ${title} in Plex`} disabled={sending} onClick={onFind}>Match in Plex</Button>
                    {!!slskd && !sending && <Button color="inherit" aria-label={`Send ${title} to SLSKD`} disabled={busy} onClick={onSendClick}>Send to SLSKD</Button>}
                    {!!slskd && !!sending && <Button color="inherit" aria-label={`Stop sending ${title}`} startIcon={<Close />} onClick={onStopClick}>Stop</Button>}
                    {!!tidal?.[0] && <Button color="inherit" startIcon={<OpenInNew />} href={`https://tidal.com/browse/track/${tidal[0]}`} target="_blank" rel="noopener noreferrer">Tidal</Button>}
                    {!!link && <Button color="inherit" startIcon={<OpenInNew />} href={link.url} target="_blank" rel="noopener noreferrer">{link.site}</Button>}
                </Box>
            </Box>
            {!!outcome && !sending &&
                <div role="status">
                    <Message severity={outcome.sent ? 'success' : 'error'} title={outcome.title}>{outcome.text}</Message>
                    {!!outcome.details &&
                        <Box sx={{ mt: 1 }}>
                            <Details summary="Details">
                                {outcome.details.map(line => <Box key={line} sx={{ mt: 0.5, fontSize: 14, color: 'text.secondary', overflowWrap: 'anywhere' }}>{line}</Box>)}
                            </Details>
                        </Box>
                    }
                </div>
            }
            {!!finding && <FindSongDialog title={title} artist={artists[0] ?? ''} onClose={onCloseFind} onPick={onPickSong} />}
        </Box>
    );
}
