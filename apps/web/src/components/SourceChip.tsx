import { cardSource, SOURCE_NAMES } from "@/helpers/playlistCard";
import FilterChip from "./FilterChip";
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
    const icon = source && source !== 'plex' ? <SourceLogo source={source} size={18} decorative /> : undefined;

    return <FilterChip value={source} label={`${source ? SOURCE_NAMES[source] : 'All'} ${count}`} icon={icon} active={active} onPick={onPick} />;
}
