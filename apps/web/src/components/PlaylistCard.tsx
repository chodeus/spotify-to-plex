import { errorBoundary } from "@/helpers/errors/errorBoundary";
import { cardOrigin, cardSource, cardStatus, type LastSync } from "@/helpers/playlistCard";
import type { SavedItem } from "@spotify-to-plex/shared-types/spotify/SavedItem";
import { DeleteOutlined, MoreHoriz, QueueMusic, Tune } from "@mui/icons-material";
import { Box, Checkbox, IconButton, ListItemIcon, Menu, MenuItem, Typography } from "@mui/material";
import axios from "axios";
import Link from "next/link";
import { enqueueSnackbar } from "notistack";
import { type MouseEvent, useCallback, useState } from "react";
import { confirm } from "./ConfirmProvider/ConfirmProvider";
import Cover from "./Cover";
import SourceLogo from "./SourceLogo";
import StatusLine from "./StatusLine";

type Props = {
    readonly item: SavedItem
    readonly lastSync?: LastSync
    /** Whether the last syncs were read: without them the card says nothing about its own */
    readonly known: boolean
    /** Whether the card is selected; undefined while no cards are being selected */
    readonly selected?: boolean
    readonly onSelect: (id: string, shiftKey: boolean) => void
    readonly onSettings: (item: SavedItem) => void
    readonly onRemoved: () => void
}

export default function PlaylistCard(props: Props) {
    const { item, lastSync, known, selected, onSelect, onSettings, onRemoved } = props;
    const { id, title, image, type } = item;
    const selecting = selected !== undefined;
    const source = cardSource(item);
    const status = known ? cardStatus(item, lastSync, new Date()) : undefined;
    const songsPath = type === 'plex-media' ? undefined : `/import/${encodeURIComponent(id)}`;
    // While cards are being selected, a click on the title selects too
    const href = selecting ? undefined : songsPath;

    const [menu, setMenu] = useState<HTMLElement | null>(null);
    const onOpenMenu = useCallback((e: MouseEvent<HTMLElement>) => setMenu(e.currentTarget), []);
    const onCloseMenu = useCallback(() => setMenu(null), []);

    const onCardClick = useCallback((e: MouseEvent) => onSelect(id, e.shiftKey), [id, onSelect]);

    const onSettingsClick = useCallback(() => {
        setMenu(null);
        onSettings(item);
    }, [item, onSettings]);

    const onRemoveClick = useCallback(() => {
        setMenu(null);
        errorBoundary(async () => {
            await confirm({
                title: `Remove “${title}”?`,
                content: `${item.sync ? 'It stops syncing. ' : ''}What is in Plex stays.`,
                confirmationText: 'Remove'
            });
            await axios.delete('/api/saved-items', { params: { id } });
            enqueueSnackbar(`Removed ${title}`);
            onRemoved();
        });
    }, [id, item.sync, onRemoved, title]);

    const border = status?.kind === 'error' ? '#7a3b36' : 'divider';

    return (
        <Box
            component="article"
            onClick={selecting ? onCardClick : undefined}
            sx={{ display: 'flex', alignItems: 'center', gap: 1.75, minWidth: 0, p: '12px 6px 12px 12px', bgcolor: '#1f1f1f', border: 1, borderColor: selected ? 'primary.main' : border, borderRadius: 2, ...selecting && { cursor: 'pointer', userSelect: 'none' } }}>
            <Cover src={image} size={60} />
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, flex: 1, minWidth: 0, fontSize: 14, color: 'text.secondary' }}>
                <Typography component={href ? Link : 'span'} href={href} sx={{ color: 'text.primary', fontSize: 16, fontWeight: 500, lineHeight: 1.3, textDecoration: 'none', overflowWrap: 'anywhere' }}>{title}</Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    {source !== 'plex' && <SourceLogo source={source} size={16} decorative />}
                    {cardOrigin(item)}
                </Box>
                {!!status && <StatusLine status={status} />}
            </Box>
            {selecting ?
                <Checkbox checked={selected} slotProps={{ input: { 'aria-label': title, readOnly: true } }} /> :
                <IconButton aria-label={`Actions for ${title}`} aria-haspopup="menu" onClick={onOpenMenu} sx={{ width: 44, height: 44, flex: 'none' }}><MoreHoriz /></IconButton>
            }
            <Menu anchorEl={menu} open={!!menu} onClose={onCloseMenu}>
                {!!songsPath && <MenuItem component={Link} href={songsPath}><ListItemIcon><QueueMusic /></ListItemIcon>Songs and matches</MenuItem>}
                <MenuItem onClick={onSettingsClick}><ListItemIcon><Tune /></ListItemIcon>Settings</MenuItem>
                <MenuItem onClick={onRemoveClick} sx={{ color: 'error.light' }}><ListItemIcon sx={{ color: 'inherit' }}><DeleteOutlined /></ListItemIcon>Remove</MenuItem>
            </Menu>
        </Box>
    );
}
