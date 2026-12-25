import { Chip } from "@mui/material";
import { type ReactElement, useCallback } from "react";

type Props<T> = {
    /** Undefined for all */
    readonly value: T | undefined
    readonly label: string
    readonly icon?: ReactElement
    readonly active: boolean
    readonly onPick: (value: T | undefined) => void
}

/** One choice of what a list shows. */
export default function FilterChip<T>(props: Props<T>) {
    const { value, label, icon, active, onPick } = props;
    const onClick = useCallback(() => onPick(value), [onPick, value]);

    return (
        <Chip
            component="button"
            variant="outlined"
            aria-pressed={active}
            icon={icon}
            label={label}
            onClick={onClick}
            sx={{ height: 44, px: 1, borderRadius: 22, fontSize: 15, ...active && { bgcolor: '#2e270f', borderColor: 'primary.main' } }} />
    );
}
