import type { CardStatus } from "@/helpers/playlistCard";
import { Check, RemoveCircleOutlineOutlined, Sync, WarningAmber } from "@mui/icons-material";
import { Box, Tooltip } from "@mui/material";

export const STATUS_ICONS: Record<CardStatus['kind'], typeof Check> = { ok: Check, warning: WarningAmber, error: WarningAmber, off: RemoveCircleOutlineOutlined, running: Sync };
export const STATUS_COLORS: Record<CardStatus['kind'], string> = { ok: 'success.light', warning: 'primary.main', error: 'error.light', off: 'text.secondary', running: 'primary.main' };

/** How the last sync went, in one line with its mark. */
export default function StatusLine({ status }: { readonly status: CardStatus }) {
    const { kind, text, detail = '' } = status;
    const Icon = STATUS_ICONS[kind];

    return (
        <Tooltip describeChild title={detail} enterTouchDelay={0} leaveTouchDelay={8000}>
            <Box tabIndex={detail ? 0 : undefined} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, width: 'fit-content', color: kind === 'error' ? 'error.light' : undefined }}>
                <Icon sx={{ fontSize: 16, color: STATUS_COLORS[kind] }} />
                {text}
            </Box>
        </Tooltip>
    );
}
