import { cardSource, cardStatus, type LastSync, SOURCE_NAMES, syncRhythm } from "@/helpers/playlistCard";
import { songCount } from "@/helpers/playlistSongs";
import type { GetPlexPlaylistIdResponse } from "@/pages/api/playlists/[id]";
import { plexTargetOf } from "@spotify-to-plex/shared-types/spotify/PlexTargets";
import type { SavedItem } from "@spotify-to-plex/shared-types/spotify/SavedItem";
import { Add, EditOutlined, MoreHoriz, OpenInNew, Search, Sync, Tune } from "@mui/icons-material";
import { Box, Button, IconButton, ListItemIcon, Menu, MenuItem, Tooltip, Typography } from "@mui/material";
import { type MouseEvent, useCallback, useState } from "react";
import Cover from "./Cover";
import SourceLogo from "./SourceLogo";
import StatusLine from "./StatusLine";

const PHONE = { display: { md: 'none' } };
const WIDE = { display: { xs: 'none', md: 'inline-flex' } };

type Props = {
    readonly item: SavedItem
    /** What its source calls it, and what is on it */
    readonly source: { readonly title: string; readonly image: string; readonly songs: number }
    readonly lastSync?: LastSync
    /** Whether the last syncs were read: without them nothing is said about this one's */
    readonly known: boolean
    /** Its playlist in Plex, once there is one */
    readonly inPlex?: GetPlexPlaylistIdResponse
    /** Whether every song has its answer, so that the playlist can go to Plex */
    readonly ready: boolean
    readonly saving: boolean
    /** Whether the songs can be searched again now */
    readonly canSearch: boolean
    readonly onSave: () => void
    readonly onRename: () => void
    readonly onSettings: () => void
    readonly onSearchAgain: () => void
}

/** A playlist's name and state, with what can be done with it. */
export default function PlaylistHeader(props: Props) {
    const { item, source, lastSync, known, inPlex, ready, saving, canSearch, onSave, onRename, onSettings, onSearchAgain } = props;
    const origin = cardSource(item);
    const rhythm = syncRhythm(item);
    // Only the sync makes a collection, so for one of those the button names what it writes
    const written = plexTargetOf(item) === 'playlist' ? 'in Plex' : 'playlist';

    const [menu, setMenu] = useState<HTMLElement | null>(null);
    const onOpenMenu = useCallback((e: MouseEvent<HTMLElement>) => setMenu(e.currentTarget), []);
    const onCloseMenu = useCallback(() => setMenu(null), []);
    const onMenuSettings = useCallback(() => {
        setMenu(null);
        onSettings();
    }, [onSettings]);
    const onMenuSearch = useCallback(() => {
        setMenu(null);
        onSearchAgain();
    }, [onSearchAgain]);

    return (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: { xs: 2, md: 2.5 } }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 1.75, md: 2.5 }, flex: '1 1 320px', minWidth: 0 }}>
                <Cover src={source.image} size={{ xs: 64, md: 96 }} />
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, minWidth: 0, fontSize: { xs: 14, md: 15 }, color: 'text.secondary' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: 'text.primary' }}>
                        <Typography variant="h1" sx={{ fontSize: { xs: 24, md: 32 } }}>{item.title}</Typography>
                        <Tooltip title="Change the name in Plex">
                            <IconButton aria-label="Change the name in Plex" onClick={onRename} sx={{ width: 44, height: 44, flex: 'none', my: -1 }}><EditOutlined sx={{ fontSize: 20 }} /></IconButton>
                        </Tooltip>
                    </Box>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 14px' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                            {origin !== 'plex' && <SourceLogo source={origin} size={16} />}
                            {songCount(source.songs)}{!!rhythm && `, ${rhythm}`}
                        </Box>
                        {source.title !== item.title && <span>On {SOURCE_NAMES[origin]}: {source.title}</span>}
                        {!!known && <StatusLine status={cardStatus(item, lastSync, new Date())} />}
                    </Box>
                </Box>
            </Box>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, '& .MuiButton-root': { minHeight: 44, px: 2 } }}>
                <Button variant="contained" startIcon={inPlex ? <Sync /> : <Add />} loading={saving} loadingPosition="start" disabled={!ready} onClick={onSave}>{inPlex ? 'Update' : 'Create'} {written}</Button>
                {/* No link for a Plex Home user's playlist: Plex Web opens as the owner, who can't see it */}
                {(!inPlex || !!inPlex.link) &&
                    <Button
                        component="a"
                        color="inherit"
                        startIcon={<OpenInNew />}
                        disabled={!inPlex}
                        href={inPlex?.link}
                        target="_blank"
                        aria-label="Open in Plex">
                        Open<Box component="span" sx={WIDE}>&nbsp;in Plex</Box>
                    </Button>
                }
                <Button color="inherit" startIcon={<Tune />} onClick={onSettings} sx={WIDE}>Settings</Button>
                <Button color="inherit" startIcon={<Search />} title="Searches again for every song that you did not match by hand" disabled={!canSearch} onClick={onSearchAgain} sx={WIDE}>Search again</Button>
                <IconButton aria-label="More actions" aria-haspopup="menu" onClick={onOpenMenu} sx={{ ...PHONE, width: 44, height: 44 }}><MoreHoriz /></IconButton>
                <Menu anchorEl={menu} open={!!menu} onClose={onCloseMenu}>
                    <MenuItem onClick={onMenuSettings}><ListItemIcon><Tune /></ListItemIcon>Settings</MenuItem>
                    <MenuItem disabled={!canSearch} onClick={onMenuSearch}><ListItemIcon><Search /></ListItemIcon>Search again</MenuItem>
                </Menu>
            </Box>
        </Box>
    );
}
