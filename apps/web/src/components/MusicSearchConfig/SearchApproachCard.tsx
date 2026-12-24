import type { SearchApproachConfig } from '@spotify-to-plex/music-search/types/SearchApproachConfig';
import { DeleteOutlined } from '@mui/icons-material';
import { Box, Checkbox, FormControlLabel, IconButton, Paper, TextField, Tooltip } from '@mui/material';
import { type ChangeEvent, useCallback } from 'react';

const STEPS = [
    { flag: 'filtered', name: 'Remove filter words' },
    { flag: 'trim', name: 'Cut at separators' },
    { flag: 'removeQuotes', name: 'Remove quotes' }
] as const;

type Props = {
    readonly approach: SearchApproachConfig
    readonly index: number
    /** The only one left has to stay: a sync cannot search without one */
    readonly only: boolean
    /** Without an approach: it is removed */
    readonly onChange: (index: number, approach?: SearchApproachConfig) => void
}

/** One way to search: its name, and what is done to a song's names before it. */
export default function SearchApproachCard({ approach, index, only, onChange }: Props) {
    // ignoreQuotes is the older name of removeQuotes, which wins
    const steps = { removeQuotes: approach.ignoreQuotes, ...approach };
    const onNameChange = useCallback((e: ChangeEvent<HTMLInputElement>) => onChange(index, { ...approach, id: e.target.value }), [approach, index, onChange]);
    const onStepChange = useCallback((e: ChangeEvent<HTMLInputElement>) => onChange(index, { ...approach, [e.target.name]: e.target.checked }), [approach, index, onChange]);
    const onRemove = useCallback(() => onChange(index), [index, onChange]);

    return (
        <Paper variant="outlined" component="li" sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 1.75, pl: 2, pr: 1, bgcolor: '#121212' }}>
            <Box sx={{ flex: 1, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 24px' }}>
                <TextField
                    label="Name"
                    size="small"
                    autoFocus={!approach.id}
                    value={approach.id}
                    onChange={onNameChange}
                    slotProps={{ inputLabel: { shrink: true }, htmlInput: { required: true } }}
                    sx={{ flex: '1 1 200px' }} />
                <Box sx={{ flex: '2 1 380px' }}>
                    {STEPS.map(({ flag, name }) => (
                        <FormControlLabel key={flag} control={<Checkbox name={flag} size="small" checked={!!steps[flag]} onChange={onStepChange} />} label={name} />
                    ))}
                </Box>
            </Box>
            <Tooltip title={only ? 'A sync cannot search without one' : ''}>
                <span>
                    <IconButton aria-label={`Remove ${approach.id || 'this approach'}`} disabled={only} onClick={onRemove}><DeleteOutlined /></IconButton>
                </span>
            </Tooltip>
        </Paper>
    );
}
