import { cardSource, SOURCE_NAMES } from "@/helpers/playlistCard";
import { Chip } from "@mui/material";
import { useCallback } from "react";
import SourceLogo from "./SourceLogo";

export type CardSource = ReturnType<typeof cardSource>;

type Props = {
    /** Left out for all sources */
    readonly source?: CardSource
    readonly count: number
    readonly active: boolean
    readonly onPick: (source?: CardSource) => void
}

/** Shows only one source's cards. */
export default function SourceChip(props: Props) {
    const { source, count, active, onPick } = props;
    const onClick = useCallback(() => onPick(source), [onPick, source]);

    return (
        <Chip
            component="button"
            variant="outlined"
            aria-pressed={active}
            icon={source && source !== 'plex' ? <SourceLogo source={source} size={18} decorative /> : undefined}
            label={`${source ? SOURCE_NAMES[source] : 'All'} ${count}`}
            onClick={onClick}
            sx={{ height: 44, px: 1, borderRadius: 22, fontSize: 15, ...active && { bgcolor: '#2e270f', borderColor: 'primary.main' } }} />
    );
}
