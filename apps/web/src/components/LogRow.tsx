import { duration, type LogRowData } from "@/helpers/logRows";
import type { CardStatus } from "@/helpers/playlistCard";
import type { Source } from "@spotify-to-plex/shared-utils/sources/sourceLinks";
import { OpenInNew } from "@mui/icons-material";
import { Box, Button, Chip, type ChipProps, Typography } from "@mui/material";
import BMoment from "./BMoment";
import SourceLogo from "./SourceLogo";
import { STATUS_COLORS } from "./StatusLine";

const CHIP_COLORS: Record<CardStatus['kind'], ChipProps['color']> = { ok: 'success', warning: 'primary', error: 'error', running: 'primary', off: 'default' };

type Props = {
    readonly row: LogRowData
    readonly source?: Source
}

/** One line of a log. */
export default function LogRow({ row, source }: Props) {
    const { title, kind, word, start, end, note, harmony } = row;

    return (
        <Box component="li" sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 20px', minHeight: 60, p: '8px 20px', borderTop: 1, borderColor: 'divider', color: 'text.secondary', fontSize: 15, '& > :empty': { display: { xs: 'none', md: 'block' } } }}>
            <Box sx={{ flex: '1 1 320px', minWidth: 0 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, color: 'text.primary' }}>
                    {!!source && <SourceLogo source={source} size={18} />}
                    <Typography sx={{ minWidth: 0, fontSize: 16 }}>{title}</Typography>
                </Box>
                {!!note && <Box sx={{ color: kind === 'ok' ? undefined : STATUS_COLORS[kind], fontSize: 14 }}>{note}</Box>}
            </Box>
            {!!harmony && <Button href={harmony} target="_blank" rel="noopener noreferrer" startIcon={<OpenInNew />}>Import with Harmony</Button>}
            <Box sx={{ width: { md: 110 } }}>{!!start && <BMoment date={start} format="D MMM HH:mm" />}</Box>
            <Box sx={{ width: { md: 70 } }}>{!!start && !!end && duration(end - start)}</Box>
            <Box sx={{ width: { md: 112 } }}><Chip variant="outlined" size="small" color={CHIP_COLORS[kind]} label={word} sx={{ color: kind === 'off' ? undefined : STATUS_COLORS[kind] }} /></Box>
        </Box>
    );
}
