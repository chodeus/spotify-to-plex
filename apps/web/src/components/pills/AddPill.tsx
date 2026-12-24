import { Chip } from '@mui/material';
import type { MouseEvent } from 'react';

type Props = {
    readonly label: string
    readonly onClick: (e: MouseEvent<HTMLElement>) => void
}

/** Adds a comparison to a rule. */
export default function AddPill({ label, onClick }: Props) {
    return (
        <Chip
            variant="outlined"
            aria-label={label}
            aria-haspopup="dialog"
            label="+ Add"
            onClick={onClick}
            sx={{ height: 36, borderRadius: 4.5, border: '1px dashed #6a6a6a', color: 'text.secondary', fontSize: 15 }} />
    );
}
