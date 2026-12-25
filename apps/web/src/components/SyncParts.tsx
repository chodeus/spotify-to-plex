import { partAbout, partStatus, SYNC_PARTS } from "@/helpers/syncParts";
import { STEP_NAMES } from "@spotify-to-plex/shared-utils/sync/syncProblem";
import { usePolled } from "@/hooks/usePolled";
import { useStartSync } from "@/hooks/useStartSync";
import type { SyncPart, SyncPartsResponse } from "@/pages/api/sync/parts";
import { PlayArrowOutlined } from "@mui/icons-material";
import { Alert, Box, Button, CircularProgress, Paper, Typography } from "@mui/material";
import StatusLine from "./StatusLine";

type RowProps = {
    readonly step: (typeof SYNC_PARTS)[number]
    readonly part: SyncPart
    readonly onStarted: () => void
}

function PartRow({ step, part, onStarted }: RowProps) {
    const { type } = step;
    const { ready, running } = part;
    const { starting, onStart } = useStartSync(type, onStarted);
    const { detail, ...status } = partStatus(part, new Date());

    return (
        <Box component="li" sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: '12px 8px 12px 20px', borderTop: 1, borderColor: 'divider' }}>
            <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 20px', color: 'text.secondary', fontSize: 14 }}>
                <Box sx={{ flex: '1 1 200px', minWidth: 0 }}>
                    <Typography component="h3" sx={{ color: 'text.primary', fontSize: 16, fontWeight: 500 }}>{STEP_NAMES[type]}</Typography>
                    {partAbout(step, part)}
                    {!!detail && <Box sx={{ color: 'error.light' }}>{detail}</Box>}
                </Box>
                <Box sx={{ flex: '0 1 190px' }}><StatusLine status={status} /></Box>
            </Box>
            <Box sx={{ width: 88, flex: 'none' }}>
                {!!ready && <Button
                    variant="text"
                    aria-label={`Run ${STEP_NAMES[type]} now`}
                    loading={starting}
                    loadingPosition="start"
                    disabled={running}
                    startIcon={<PlayArrowOutlined />}
                    onClick={onStart}>Run</Button>}
            </Box>
        </Box>
    );
}

/** Each part of the nightly sync: its last run, and a button that runs it now. */
export default function SyncParts() {
    const { data, failed, reload } = usePolled<SyncPartsResponse>('/api/sync/parts', { everyMs: 5000 });

    return (
        <Paper variant="outlined" component="section">
            <Typography component="h2" sx={{ p: '16px 20px 12px', fontSize: 18, fontWeight: 500 }}>Parts</Typography>
            {!!failed && <Alert severity="error" sx={{ m: 2, mt: 0 }} action={<Button color="inherit" size="small" onClick={reload}>Try again</Button>}>
                The state of the sync could not be read
            </Alert>}
            {!data && !failed && <CircularProgress sx={{ display: 'block', mx: 'auto', my: 3 }} />}
            {!!data &&
                <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
                    {SYNC_PARTS.map(step => <PartRow key={step.type} step={step} part={data[step.type]} onStarted={reload} />)}
                </Box>
            }
        </Paper>
    );
}
