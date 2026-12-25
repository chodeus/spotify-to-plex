import { handToAnalyzer } from "@/helpers/analyzerHandoff";
import { songFor } from "@/helpers/playlistSongs";
import type { SongMatch } from "@/helpers/plex/withManualPick";
import type { PlexTrack } from "@spotify-to-plex/plex-music-search/types/PlexTrack";
import type { Track } from "@spotify-to-plex/shared-types/spotify/Track";
import type { Source } from "@spotify-to-plex/shared-utils/sources/sourceLinks";
import { ArrowForward, Check, EditOutlined, QueueMusic, WarningAmber } from "@mui/icons-material";
import { Box, Button, CircularProgress, IconButton, Link, Tooltip } from "@mui/material";
import { type ReactNode, useCallback, useState } from "react";
import ManualSearchPopup from "./popups/ManualSearchPopup";
import SongMatches from "./SongMatches";
import SourceLogo from "./SourceLogo";

type Props = {
    readonly track: Track
    readonly source: Source
    readonly match?: SongMatch
    /** Not asked for in Plex yet */
    readonly loading: boolean
    /** With its matches shown from the start */
    readonly open?: boolean
    readonly onPick: (track: Track, song: PlexTrack) => void
}

/** A song's title and artist: below each other, and in one line on a phone. */
function Names({ mark, title, artist, small }: { readonly mark: ReactNode; readonly title: string; readonly artist: string; readonly small?: boolean }) {
    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0.75, md: 1.25 }, minWidth: 0, ...small && { color: { xs: 'text.secondary', md: 'inherit' } } }}>
            {mark}
            <Box sx={{ minWidth: 0, fontSize: { xs: small ? 14 : 16, md: 16 }, lineHeight: 1.35, overflowWrap: 'anywhere' }}>
                {title}
                {!!artist && <Box component="span" sx={{ display: { xs: 'inline', md: 'none' } }}>, </Box>}
                <Box component="span" sx={{ display: { md: 'block' }, color: 'text.secondary', fontSize: { xs: 'inherit', md: 14 } }}>{artist}</Box>
            </Box>
        </Box>
    );
}

type SongActionsProps = {
    readonly title: string
    /** How many songs in Plex matched */
    readonly count: number
    readonly loading: boolean
    readonly missing: boolean
    readonly found: boolean
    readonly showMatches: boolean
    readonly onToggleMatches: () => void
    readonly onSearch: () => void
}

function SongActions({ title, count, loading, missing, found, showMatches, onToggleMatches, onSearch }: SongActionsProps) {
    return (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 0.5, flex: 'none', minWidth: { md: 232 } }}>
            {!!loading && <CircularProgress size={20} aria-label="Matching" sx={{ mx: 1.5 }} />}
            {count > 1 &&
                <>
                    <Button startIcon={<QueueMusic />} aria-expanded={showMatches} onClick={onToggleMatches} color={showMatches ? 'primary' : 'inherit'} sx={{ display: { xs: 'none', md: 'inline-flex' }, minHeight: 44 }}>{count} matches</Button>
                    <IconButton aria-label={`${count} matches`} aria-expanded={showMatches} onClick={onToggleMatches} color="primary" sx={{ display: { md: 'none' }, width: 44, height: 44 }}><QueueMusic /></IconButton>
                </>
            }
            {!!found &&
                <Tooltip title="Found in Plex">
                    <Check aria-label="Found in Plex" sx={{ display: { xs: 'none', md: 'block' }, width: 44, fontSize: 20, color: 'success.light' }} />
                </Tooltip>
            }
            {!!missing && <Button color="inherit" startIcon={<EditOutlined />} onClick={onSearch} sx={{ display: { xs: 'none', md: 'inline-flex' }, minHeight: 44 }}>Match by hand</Button>}
            {!loading &&
                <Tooltip title="Match by hand">
                    <IconButton aria-label={`Match ${title} by hand`} onClick={onSearch} sx={{ display: missing ? { md: 'none' } : undefined, width: 44, height: 44 }}><EditOutlined sx={{ fontSize: 20 }} /></IconButton>
                </Tooltip>
            }
        </Box>
    );
}

/** One song of the playlist, and the song in Plex that stands for it. */
export default function SongRow(props: Props) {
    const { track, source, match, loading, open = false, onPick } = props;
    const { title, artists } = track;
    const song = songFor(match);
    const count = match?.result.length ?? 0;
    const missing = !!match && !song;

    const [searching, setSearching] = useState(false);
    const onSearch = useCallback(() => setSearching(true), []);
    const onCloseSearch = useCallback(() => setSearching(false), []);
    const onPickSong = useCallback((picked: PlexTrack) => {
        setSearching(false);
        onPick(track, picked);
    }, [onPick, track]);

    const [showMatches, setShowMatches] = useState(open);
    const onToggleMatches = useCallback(() => setShowMatches(shown => !shown), []);

    const onTest = useCallback(() => {
        handToAnalyzer(track);
        window.open('/settings/matching/test', '_blank');
    }, [track]);

    return (
        <Box component="li" sx={{ borderTop: 1, borderColor: 'divider' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0.5, md: 2 }, minHeight: 60, py: { xs: 1, md: 0.75 }, pl: { xs: 1.75, md: 2 }, pr: { xs: 0, md: 1 } }}>
                <Box sx={{ display: { xs: 'flex', md: 'grid' }, gridTemplateColumns: 'minmax(0, 1fr) 16px minmax(0, 1fr)', flexDirection: 'column', alignItems: { md: 'center' }, gap: { xs: 0.25, md: 2 }, flex: 1, minWidth: 0 }}>
                    <Names mark={<Box component="span" sx={{ display: { xs: 'none', md: 'flex' } }}><SourceLogo source={source} size={16} /></Box>} title={title} artist={artists.join(', ')} />
                    <ArrowForward sx={{ display: { xs: 'none', md: 'block' }, fontSize: 16, color: 'text.secondary' }} />
                    {!!song && <Names small mark={<img src="/img/plex.png" alt="Plex" width={16} height={16} style={{ flex: 'none' }} />} title={song.title} artist={song.artist.title} />}
                    {!!missing &&
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 10px', color: 'error.light', fontSize: { xs: 14, md: 15 } }}>
                            <WarningAmber sx={{ fontSize: 16 }} />
                            Not found in Plex
                            <Tooltip title="Tests this song in a new tab: what Plex answers, and which filters it passes">
                                <Link component="button" type="button" onClick={onTest} sx={{ color: 'text.secondary', fontSize: 'inherit' }}>See why</Link>
                            </Tooltip>
                        </Box>
                    }
                    {!loading && !match && <Box sx={{ color: 'text.secondary', fontSize: { xs: 14, md: 15 } }}>Not loaded</Box>}
                </Box>
                <SongActions
                    title={title}
                    count={count}
                    loading={loading}
                    missing={missing}
                    found={!!song}
                    showMatches={showMatches}
                    onToggleMatches={onToggleMatches}
                    onSearch={onSearch} />
            </Box>
            {!!match && count > 1 && !!showMatches && <SongMatches match={match} onPick={onPickSong} />}
            {!!searching && <ManualSearchPopup title={title} artist={artists[0] ?? ''} onClose={onCloseSearch} onSelect={onPickSong} />}
        </Box>
    );
}
