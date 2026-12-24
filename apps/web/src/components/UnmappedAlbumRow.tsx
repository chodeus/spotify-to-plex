import type { UnmappedState } from "@/helpers/unmappedAlbums";
import type { UnmappedAction } from "@/hooks/useUnmappedAlbums";
import { OpenInNew, Search, Sync, VisibilityOffOutlined } from "@mui/icons-material";
import { Box, Button, Chip, IconButton, Tooltip, Typography } from "@mui/material";
import type { UnmappedAlbum } from "@spotify-to-plex/shared-types/lidarr/UnmappedAlbum";
import { harmonyImportUrl, musicBrainzReleaseEditUrl, musicBrainzReleaseGroupUrl, musicBrainzSearchUrl } from "@spotify-to-plex/shared-utils/musicbrainz/importLinks";
import { useCallback } from "react";
import BMoment from "./BMoment";

/** The pages outside the app where the album's problem is solved. */
function fixLinks(album: UnmappedAlbum, group: UnmappedState['group']) {
    const { spotify_album_id: id, stage, releases_without_status: releases = [], musicbrainz_release_group_id: releaseGroup } = album;
    // Only for one that MusicBrainz lacks: importing another would make a duplicate
    const harmony = group === 'harmony' ? harmonyImportUrl(id) : undefined;
    if (harmony)
        return [{ text: 'Import with Harmony', href: harmony }];

    if (stage === 'release_status')
        return releases.map((release, i) => ({ text: releases.length > 1 ? `Set status ${i + 1}` : 'Set status', href: musicBrainzReleaseEditUrl(release) }));

    return stage === 'shared_album' && releaseGroup ? [{ text: 'Open in MusicBrainz', href: musicBrainzReleaseGroupUrl(releaseGroup) }] : [];
}

type Props = {
    readonly album: UnmappedAlbum
    readonly state: UnmappedState
    /** Why the last check from this page did not send it */
    readonly result?: string
    readonly busy?: UnmappedAction
    readonly onAct: (album: UnmappedAlbum, action: UnmappedAction) => void
}

/** One album that Lidarr cannot add, with what to do about it. */
export default function UnmappedAlbumRow(props: Props) {
    const { album, state, result, busy, onAct } = props;
    const { artist_name, album_name, first_seen, found_in_musicbrainz, last_checked, attempts, dismissed } = album;
    const { group, label, color, hint } = state;
    const onCheckClick = useCallback(() => onAct(album, 'check'), [album, onAct]);
    const onHideClick = useCallback(() => onAct(album, 'hide'), [album, onAct]);
    const name = `${artist_name} - ${album_name}`;

    if (dismissed)
        return (
            <Box component="li" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, p: '10px 12px 10px 20px', borderTop: 1, borderColor: 'divider', color: 'text.secondary' }}>
                <span>{name}, hidden</span>
                <Button aria-label={`Show ${name} again`} loading={busy === 'hide'} onClick={onHideClick} sx={{ flex: 'none' }}>Show again</Button>
            </Box>
        );

    return (
        <Box component="li" sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 20px', p: '14px 8px 14px 20px', borderTop: 1, borderColor: 'divider' }}>
            <Box sx={{ flex: '1 1 440px', minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 0.5, fontSize: 14 }}>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 10px' }}>
                    <Typography component="h2" sx={{ fontSize: 16, fontWeight: 500 }}>{name}</Typography>
                    {!!label && <Chip variant="outlined" size="small" color={color} label={label} sx={{ color: `${color}.light` }} />}
                </Box>
                <Box sx={{ color: 'text.secondary' }}>
                    First seen <BMoment date={first_seen} format="D MMM YYYY" />
                    {!!found_in_musicbrainz && <>, in MusicBrainz <BMoment date={found_in_musicbrainz} variant="from-now" /></>}
                    , checked <BMoment date={last_checked} variant="from-now" />
                    {attempts > 1 && `, ${attempts} checks`}
                </Box>
                {!!hint && <span>{hint}</span>}
                {!!result && <Box role="status" sx={{ color: 'error.light' }}>{result}</Box>}
            </Box>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.5, ml: { xs: -1, md: 0 } }}>
                {fixLinks(album, group).map(({ text, href }) => (
                    <Button key={href} href={href} target="_blank" rel="noopener noreferrer" startIcon={<OpenInNew />} sx={{ ml: { xs: 1, md: 0 } }}>{text}</Button>
                ))}
                <Box sx={{ display: 'flex', gap: 0.5, '& .MuiIconButton-root': { color: 'text.secondary' } }}>
                    <Tooltip title="Search MusicBrainz first, in case it has another name there">
                        <IconButton aria-label={`Search MusicBrainz for ${name}`} href={musicBrainzSearchUrl(artist_name, album_name)} target="_blank" rel="noopener noreferrer"><Search /></IconButton>
                    </Tooltip>
                    <Tooltip title="Check again now, and send to Lidarr if found">
                        <span><IconButton aria-label={`Check ${name} again now`} loading={busy === 'check'} disabled={!!busy} onClick={onCheckClick}><Sync /></IconButton></span>
                    </Tooltip>
                    <Tooltip title="Hide: not importing this one">
                        <span><IconButton aria-label={`Hide ${name}`} loading={busy === 'hide'} disabled={!!busy} onClick={onHideClick}><VisibilityOffOutlined /></IconButton></span>
                    </Tooltip>
                </Box>
            </Box>
        </Box>
    );
}
