import { pillText } from '@/helpers/matchFilterNames';
import type { Pill } from '@/types/MatchFilterTypes';
import { Chip } from '@mui/material';
import type { MouseEvent } from 'react';

type Props = {
    readonly pill: Pill
    readonly index: number
    readonly onClick: (e: MouseEvent<HTMLElement>) => void
}

/** One comparison of a rule, which opens the ways to compare; its place in the rule is in data-index. */
export default function FieldPill({ pill, index, onClick }: Props) {
    return (
        <Chip
            variant="outlined"
            data-index={index}
            aria-haspopup="dialog"
            label={pillText(pill)}
            onClick={onClick}
            sx={{ height: 36, borderRadius: 4.5, borderColor: pill.operation ? '#6b5514' : 'error.light', bgcolor: '#2e270f', fontSize: 15 }} />
    );
}
