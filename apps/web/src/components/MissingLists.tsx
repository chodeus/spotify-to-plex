import { usePolled } from "@/hooks/usePolled";
import type { MissingList } from "@/pages/api/missing-lists";
import { Alert, Box, CircularProgress, Paper, Typography } from "@mui/material";

/** The lists of missing music that the sync writes for other programs. */
export default function MissingLists() {
    const { data, failed } = usePolled<MissingList[]>('/api/missing-lists');

    return (
        <>
            <Typography sx={{ mb: 2.5, color: 'text.secondary' }}>
                Music from your playlists and albums that is not in Plex, ready to copy into another program.
            </Typography>
            {!!failed && <Alert severity="error" sx={{ mb: 2.5 }}>
                The lists could not be read
            </Alert>}
            {!data && !failed && <CircularProgress sx={{ display: 'block', mx: 'auto', my: 3 }} />}
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: 2 }}>
                {data?.map(({ title, content }) => (
                    <Paper key={title} variant="outlined" component="section" sx={{ p: '14px 18px' }}>
                        <Typography component="h2" sx={{ fontSize: 18, fontWeight: 500 }}>{title}</Typography>
                        {content === '' ?
                            <Typography variant="body2" sx={{ mt: 1, color: 'text.secondary' }}>Nothing here.</Typography> :
                            // A text field, so that “Select all” takes this list and nothing else of the page
                            <Box component="textarea" readOnly aria-label={title} value={content} sx={{ display: 'block', width: '100%', mt: 1, height: 114, resize: 'vertical', p: '10px 12px', border: 1, borderColor: 'divider', borderRadius: 1, bgcolor: 'background.default', color: 'inherit', fontFamily: 'monospace', fontSize: 14, lineHeight: 1.5, overflowWrap: 'anywhere' }} />
                        }
                    </Paper>
                ))}
            </Box>
        </>
    );
}
