// Pure: the web client imports this, so nothing here may touch node:fs
import { isSpotifyId } from '../musicbrainz/importLinks';

// These three are looked for anywhere in the text: a paste can land beside what a field already held
// A link's host opens the text or follows a space or a scheme. A link and a uri end at a letter or digit, before a sentence's full stop
const LINK_PATH = /(?:^|\s|:\/\/)(?:[\w-]+\.)+spotify\.com\/([^\s#?]*[\dA-Za-z])/i;
const URI_PARTS = /spotify:(\S*[\dA-Za-z])/;
const TRACK_URI = /spotify:track:([\dA-Za-z]+)/;

const KIND_AND_ID = /^([a-z]+):([\dA-Za-z]+)$/;

function kindAndId(parts = '') {
    const match = KIND_AND_ID.exec(parts);

    return match?.[1] && match[2] ? { kind: match[1], id: match[2] } : undefined;
}

function linkParts(text: string) {
    // The kind and id come last: a locale (/intl-de/) or an owner (/user/name/) can sit before them
    return LINK_PATH.exec(text)?.[1]?.split('/').filter(Boolean)
        .slice(-2)
        .join(':');
}

/** Kind and id, e.g. playlist and its id, from the first Spotify link in the text, else from its first uri; undefined when neither gives both. */
export function spotifyLinkParts(input: string): { kind: string; id: string } | undefined {
    return kindAndId(linkParts(input)) ?? kindAndId(URI_PARTS.exec(input)?.[1]);
}

/** The id of the track the text names: its first link's or uri's when that names a track, else the first track uri's in it (an album link's ?highlight=); undefined when it has neither. */
export function spotifyTrackIdInText(text: string) {
    const link = spotifyLinkParts(text);

    return link?.kind === 'track' ? link.id : TRACK_URI.exec(text)?.[1];
}

/** Public Spotify links for the ids of Spotify's shape; any other id gets none. */
export function spotifyLinks(kind: 'track' | 'album', ids: unknown[]) {
    return ids.filter(isSpotifyId).map(id => `https://open.spotify.com/${kind}/${id}`);
}
