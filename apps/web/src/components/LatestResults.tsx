import { cardSource } from "@/helpers/playlistCard";
import { latestResults } from "@/helpers/syncParts";
import { usePolled } from "@/hooks/usePolled";
import type { LastSyncs } from "@/pages/api/saved-items/last-sync";
import type { SavedItem } from "@spotify-to-plex/shared-types/spotify/SavedItem";
import { Alert, Box, Button, CircularProgress, Paper, Typography } from "@mui/material";
import Link from "next/link";
import SourceLogo from "./SourceLogo";
import { STATUS_COLORS, STATUS_ICONS } from "./StatusLine";

const SHOWN = 8;

/** How the last sync of the playlists and albums went. */
export default function LatestResults() {
    const { data: items, failed: noItems } = usePolled<SavedItem[]>('/api/saved-items');
    const { data: lastSyncs, failed: noSyncs } = usePolled<LastSyncs>('/api/saved-items/last-sync');
    const results = items && lastSyncs && latestResults(items, lastSyncs, new Date());
    const failed = noItems || noSyncs;

    return (
        <Paper variant="outlined" component="section">
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', p: '8px 8px 8px 20px' }}>
                <Typography component="h2" sx={{ fontSize: 18, fontWeight: 500 }}>Latest results</Typography>
                <Button component={Link} href="/sync/logs" variant="text">All logs</Button>
            </Box>
            {!!failed && <Alert severity="error" sx={{ m: 2, mt: 0 }}>
                The results could not be read
            </Alert>}
            {!results && !failed && <CircularProgress sx={{ display: 'block', mx: 'auto', my: 3 }} />}
            {results?.length === 0 && <Typography sx={{ px: 2.5, pb: 2, color: 'text.secondary' }}>
                No playlist or album on automatic sync has synced yet.
            </Typography>}
            {!!results && results.length > 0 &&
                <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
                    {results.slice(0, SHOWN).map(({ item, kind, note, when }) => {
                        const Icon = STATUS_ICONS[kind];
                        const source = cardSource(item);

                        return (
                            <Box component="li" key={item.id} sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.25, p: '11px 20px', borderTop: 1, borderColor: 'divider' }}>
                                <Icon sx={{ mt: '3px', fontSize: 18, color: STATUS_COLORS[kind] }} />
                                <Box sx={{ pt: '3px', lineHeight: 0 }}>{source !== 'plex' && <SourceLogo source={source} size={18} />}</Box>
                                <Box sx={{ flex: 1, minWidth: 0 }}>
                                    <Typography noWrap sx={{ fontSize: 16 }}>{item.title}</Typography>
                                    {!!note && <Box sx={{ color: kind === 'ok' ? 'text.secondary' : STATUS_COLORS[kind], fontSize: 14 }}>{note}</Box>}
                                </Box>
                                <Box sx={{ pt: '2px', color: 'text.secondary', fontSize: 14, whiteSpace: 'nowrap' }}>{when}</Box>
                            </Box>
                        );
                    })}
                </Box>
            }
        </Paper>
    );
}
