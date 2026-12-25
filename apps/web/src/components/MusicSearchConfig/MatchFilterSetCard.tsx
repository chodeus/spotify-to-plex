import { Check } from '@mui/icons-material';
import { Box, Button, Paper, Typography } from '@mui/material';
import { useCallback } from 'react';

export type MatchFilterSet = {
    name: string
    rules: string[]
    about: string
    goodFor: string
}

type Props = {
    readonly set: MatchFilterSet
    readonly inUse: boolean
    readonly saving: boolean
    readonly disabled: boolean
    readonly onUse: (set: MatchFilterSet) => void
}

/** One ready-made list of match filters, with its button. */
export default function MatchFilterSetCard({ set, inUse, saving, disabled, onUse }: Props) {
    const { name, about, goodFor } = set;
    const onClick = useCallback(() => onUse(set), [onUse, set]);

    return (
        <Paper variant="outlined" sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1, p: 1.75, bgcolor: '#121212', borderColor: inUse ? 'primary.main' : undefined }}>
            <Typography component="h4" sx={{ fontSize: 16, fontWeight: 500 }}>{name}</Typography>
            <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>{about}</Typography>
            <Typography sx={{ mb: 'auto', fontSize: 14 }}>{goodFor}</Typography>
            {inUse
                ? <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minHeight: 37, color: 'primary.main', fontSize: 15 }}>
                    <Check fontSize="small" />
                    In use
                </Box>
                : <Button variant="outlined" loading={saving} disabled={disabled} onClick={onClick}>Use {name}</Button>}
        </Paper>
    );
}
