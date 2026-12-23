import type { Source } from "@spotify-to-plex/shared-utils/sources/sourceLinks";

const LOGOS: Record<Source, { src: string; name: string }> = {
    spotify: { src: '/img/spotify.png', name: 'Spotify' },
    listenbrainz: { src: '/img/listenbrainz.svg', name: 'ListenBrainz' },
    applemusic: { src: '/img/applemusic.png', name: 'Apple Music' }
};

type Props = {
    readonly source: Source
}

/** The mark of the service a playlist or a track comes from. */
export default function SourceLogo(props: Props) {
    const { source } = props;
    const { src, name } = LOGOS[source];

    return <img src={src} alt={name} title={name} width={14} height={14} />;
}
