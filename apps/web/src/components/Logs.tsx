import { errorBoundary } from "@/helpers/errors/errorBoundary";
import { itemRow, lidarrRow, type LogRowData, partRow, slskdRow } from "@/helpers/logRows";
import { cardSource } from "@/helpers/playlistCard";
import { STEP_NAMES } from "@spotify-to-plex/shared-utils/sync/syncProblem";
import { usePolled } from "@/hooks/usePolled";
import type { GetLogsResponse } from "@/pages/api/logs";
import type { SyncPartsResponse } from "@/pages/api/sync/parts";
import type { SyncType } from "@spotify-to-plex/shared-types/common/sync";
import type { SavedItem } from "@spotify-to-plex/shared-types/spotify/SavedItem";
import { DeleteOutlined } from "@mui/icons-material";
import { Alert, AlertTitle, Box, Button, CircularProgress, Paper, Typography } from "@mui/material";
import axios from "axios";
import Link from "next/link";
import { useRouter } from "next/router";
import { enqueueSnackbar } from "notistack";
import { useCallback } from "react";
import BackLink from "./BackLink";
import { confirm } from "./ConfirmProvider/ConfirmProvider";
import LogRow from "./LogRow";
import MissingLists from "./MissingLists";

const TYPES = Object.keys(STEP_NAMES) as SyncType[];
const TABS = [['overview', 'Overview'], ...Object.entries(STEP_NAMES), ['missing', 'Lists of missing music']] as const;

/** The lines of one tab, and how many its log has; none before the answer that it needs. */
function rowsOf(tab: string, logs?: GetLogsResponse, parts?: SyncPartsResponse): { rows?: LogRowData[]; total?: number } {
    if (tab === 'overview')
        return { rows: parts && TYPES.map(type => partRow(type, parts[type], new Date())) };

    if (!logs || tab === 'missing')
        return {};

    const { running, items, lidarr, slskd } = logs;
    switch (tab) {
        case 'lidarr': return { rows: lidarr.rows.map(log => lidarrRow(log)), total: lidarr.total };
        case 'slskd': return { rows: slskd.rows.map(log => slskdRow(log)), total: slskd.total };
        default: return { rows: items[tab as SyncType].map(log => itemRow(log, running.includes(tab as SyncType))) };
    }
}

type LogRowsProps = {
    readonly tab: string
    readonly rows: LogRowData[]
    readonly total: number
    readonly items?: SavedItem[]
}

function LogRows({ tab, rows, total, items }: LogRowsProps) {
    const sourceOf = (id: string) => {
        const item = tab === 'playlists' || tab === 'albums' ? items?.find(saved => saved.id === id) : undefined;
        const source = item && cardSource(item);

        return source === 'plex' ? undefined : source;
    };

    if (rows.length === 0)
        return <Alert severity="info"><AlertTitle>No logs</AlertTitle>They show here when a sync has something to report.</Alert>;

    return (
        <>
            {total > rows.length && <Typography sx={{ mb: 2.5, color: 'text.secondary' }}>{rows.length} of {total}: errors first, then the latest.</Typography>}
            <Paper variant="outlined" component="ul" sx={{ m: 0, p: 0, listStyle: 'none', '& > li:first-of-type': { borderTop: 0 } }}>
                {rows.map(row => <LogRow key={row.id} row={row} source={sourceOf(row.id)} />)}
            </Paper>
        </>
    );
}

/** What the last syncs did, in a tab for each part. */
export default function Logs() {
    const { data: logs, failed: noLogs, reload: reloadLogs } = usePolled<GetLogsResponse>('/api/logs');
    const { data: parts, failed: noParts, reload: reloadParts } = usePolled<SyncPartsResponse>('/api/sync/parts');
    const { data: items } = usePolled<SavedItem[]>('/api/saved-items');
    // In the address, so that a tab can be linked to and the browser's back button works
    const { show } = useRouter().query;
    const tab = TABS.find(([name]) => name === show)?.[0] ?? 'overview';
    const failed = tab === 'overview' ? noParts : noLogs;
    const { rows, total = 0 } = rowsOf(tab, logs, parts);

    const onReload = useCallback(() => {
        reloadLogs();
        reloadParts();
    }, [reloadLogs, reloadParts]);
    const onClear = useCallback(() => {
        errorBoundary(async () => {
            await confirm({ title: 'Clear all logs?', content: 'What the last syncs did is no longer shown. Your playlists and the lists of missing music stay.', confirmationText: 'Clear logs' });
            await axios.delete('/api/logs');
            enqueueSnackbar('Logs cleared');
            onReload();
        });
    }, [onReload]);

    return (
        <>
            <BackLink href="/sync">Sync</BackLink>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, mb: 1.5 }}>
                <Typography variant="h1">Logs</Typography>
                <Button startIcon={<DeleteOutlined />} onClick={onClear}>Clear logs</Button>
            </Box>
            <Box component="nav" aria-label="Logs" sx={{ display: 'flex', flexWrap: { md: 'wrap' }, overflowX: 'auto', mb: 3, borderBottom: 1, borderColor: 'divider' }}>
                {TABS.map(([name, label]) => (
                    <Box
                        component={Link}
                        key={name}
                        href={name === 'overview' ? '/sync/logs' : `/sync/logs?show=${name}`}
                        shallow
                        scroll={false}
                        aria-current={name === tab ? 'page' : undefined}
                        sx={{ flex: 'none', display: 'flex', alignItems: 'center', minHeight: 44, px: 1.75, color: name === tab ? 'primary.main' : 'text.secondary', textDecoration: 'none', borderBottom: 3, borderColor: name === tab ? 'primary.main' : 'transparent' }}
                    >
                        {label}
                    </Box>
                ))}
            </Box>
            {tab === 'missing' && <MissingLists />}
            {tab !== 'missing' && !!failed && <Alert severity="error" sx={{ mb: 2.5 }} action={<Button color="inherit" size="small" onClick={onReload}>Try again</Button>}>
                The logs could not be read
            </Alert>}
            {tab !== 'missing' && !rows && !failed && <CircularProgress sx={{ display: 'block', mx: 'auto', my: 3 }} />}
            {!!rows && <LogRows tab={tab} rows={rows} total={total} items={items} />}
        </>
    );
}
