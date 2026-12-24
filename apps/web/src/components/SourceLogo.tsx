import type { Source } from "@spotify-to-plex/shared-utils/sources/sourceLinks";
import { Box } from "@mui/material";

const LOGOS: Record<Source, { src: string; name: string }> = {
    spotify: { src: '/img/spotify.png', name: 'Spotify' },
    listenbrainz: { src: '/img/listenbrainz.svg', name: 'ListenBrainz' },
    applemusic: { src: '/img/applemusic.png', name: 'Apple Music' }
};

type Props = {
    readonly source: Source
    readonly size?: number
    /** With the service's name in words beside the mark */
    readonly named?: boolean
    /** Its name is in the text around it */
    readonly decorative?: boolean
}

/** The mark of the service a playlist or a track comes from. */
export default function SourceLogo(props: Props) {
    const { source, size = 14, named = false, decorative = false } = props;
    const { src, name } = LOGOS[source];
    if (!named)
        return <img src={src} alt={decorative ? '' : name} title={decorative ? undefined : name} width={size} height={size} style={{ flex: 'none', objectFit: 'contain' }} />;

    return (
        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, whiteSpace: 'nowrap' }}>
            <img src={src} alt="" width={size} height={size} style={{ flex: 'none', objectFit: 'contain' }} />
            {name}
        </Box>
    );
}
