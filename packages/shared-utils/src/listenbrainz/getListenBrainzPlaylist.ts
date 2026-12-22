import axios from 'axios';
import { describeHttpError } from '@spotify-to-plex/http-client/describeHttpError';
import { httpStatusOf } from '@spotify-to-plex/http-client/httpStatusOf';
import { retryAfterMs } from '@spotify-to-plex/http-client/retryAfterMs';
import type { GetSpotifyPlaylist } from '@spotify-to-plex/shared-types/spotify/GetSpotifyPlaylist';
import type { Track } from '@spotify-to-plex/shared-types/spotify/Track';
import { USER_AGENT } from '../lidarr/utils/musicBrainzGet';
import { isMusicBrainzId } from '../musicbrainz/importLinks';

const API = 'https://api.listenbrainz.org/1';
const TRACK_EXTENSION = 'https://musicbrainz.org/doc/jspf#track';
const RECORDING_URI = 'https://musicbrainz.org/recording/';
const REQUEST = { headers: { 'User-Agent': USER_AGENT }, timeout: 30_000 };
// ListenBrainz's metadata takes no more recordings in one request
const RECORDINGS_PER_REQUEST = 1000;
// ListenBrainz answers some requests with its browser check, a web page with status 200: asked again 1s, 2s and 4s later, never solved
const PAGE_RETRIES = 3;
const PAGE_RETRY_MS = 1000;
// The seconds left of the window of ListenBrainz's rate limit, which sends no Retry-After
const RESET_IN = 'x-ratelimit-reset-in';

// The wait a 429 or 5xx names holds the next request too, whichever playlist that is for (as musicBrainzGet's heldUntil)
let heldUntil = 0;

// ListenBrainz leaves out each field it has no value for
type JspfTrack = {
    title?: unknown;
    creator?: unknown;
    album?: unknown;
    duration?: unknown;
    identifier?: unknown;
    extension?: Record<string, { additional_metadata?: { artists?: { artist_credit_name?: unknown }[]; caa_id?: unknown; caa_release_mbid?: unknown } } | undefined>;
};

type Jspf = { playlist?: { title?: unknown; creator?: unknown; track?: unknown } };

type OwnRelease = { mbid?: unknown; album_artist_name?: unknown };
// By recording id; ListenBrainz leaves out a recording it holds no data for
type Metadata = Record<string, { release?: OwnRelease | null } | undefined>;

const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const sleep = (ms: number) => new Promise(resolve => { setTimeout(resolve, ms) });

/** A public ListenBrainz playlist in the shape of a Spotify one. A failed read throws; the track list is empty only for a playlist with no tracks. */
export async function getListenBrainzPlaylist(id: string): Promise<GetSpotifyPlaylist> {
    const playlistId = isMusicBrainzId(id) ? id : undefined;
    if (!playlistId)
        throw new Error(`Not a ListenBrainz playlist id: ${id}`);

    const answer = await request(playlistId);
    const playlist = answer?.playlist;
    if (!Array.isArray(playlist?.track))
        throw new Error(`ListenBrainz answered without a track list for playlist ${id}`);

    const listed: (JspfTrack | null)[] = playlist.track;
    const read = listed.flatMap(track => readTrack(track) ?? []);
    const leftOut = listed.length - read.length;
    // Every track unreadable is a failed read at ListenBrainz: an empty list would be recorded as a sync with nothing missing
    if (leftOut > 0 && read.length === 0)
        throw new Error(`ListenBrainz gave no title or recording id for any of the ${listed.length} tracks of playlist ${id}`);

    if (leftOut > 0)
        console.log(`ListenBrainz gave no title or recording id for ${leftOut} of the ${listed.length} tracks of playlist ${id}; left out`);

    const releases = await ownReleases(id, read.map(({ track }) => track.id));

    return {
        type: 'spotify-playlist',
        source: 'listenbrainz',
        id,
        title: text(playlist.title),
        owner: text(playlist.creator),
        image: read.find(({ cover }) => cover)?.cover ?? '',
        tracks: read.map(({ track }) => onOwnRelease(track, releases[track.id]?.release))
    };
}

async function request(id: string) {
    try {
        return await json(() => axios.get<Jspf | string | undefined>(`${API}/playlist/${id}`, REQUEST));
    } catch (error) {
        if (httpStatusOf(error) === 404)
            throw new Error(`ListenBrainz has no public playlist ${id}: it may be private or deleted`);

        throw new Error(`ListenBrainz could not be read for playlist ${id}: ${describeHttpError(error)}`);
    }
}

/** The own release of each recording ListenBrainz's metadata holds: the playlist names only the release a track's cover art is on. */
async function ownReleases(id: string, recordings: string[]): Promise<Metadata> {
    const asked = [...new Set(recordings)];
    let found: Metadata = {};

    try {
        for (let from = 0; from < asked.length; from += RECORDINGS_PER_REQUEST) {
            const body = { recording_mbids: asked.slice(from, from + RECORDINGS_PER_REQUEST), inc: 'release' };
            found = { ...found, ...await json(() => axios.post<Metadata | string | null>(`${API}/metadata/recording/`, body, REQUEST)) };
        }
    } catch (error) {
        throw new Error(`ListenBrainz could not be read for the albums of playlist ${id}: ${describeHttpError(error)}`);
    }

    return found;
}

/** The data of one answer. A web page in its place is asked for again; it throws when the retries are used up. */
async function json<T>(send: () => Promise<{ data: T | string }>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
        const { data } = await afterHold(send);
        if (typeof data !== 'string')
            return data;

        if (attempt >= PAGE_RETRIES)
            throw new Error(`it sent a web page or other text in place of the data ${attempt + 1} times in a row, as its browser check does; try again later`);

        await sleep(PAGE_RETRY_MS * 2 ** attempt);
    }
}

/** One request, sent when no wait ListenBrainz has named is still on. */
async function afterHold<T>(send: () => Promise<T>): Promise<T> {
    while (Date.now() < heldUntil)
        await sleep(heldUntil - Date.now());

    try {
        return await send();
    } catch (error) {
        const named = Math.max(retryAfterMs(error, RESET_IN) ?? 0, retryAfterMs(error) ?? 0);
        heldUntil = Math.max(heldUntil, Date.now() + named);

        throw error;
    }
}

/** The track under its own release and that release's artist; with no release in the metadata it stays as it was read. */
function onOwnRelease(track: Track, release: OwnRelease | null | undefined): Track {
    const ownRelease = release?.mbid;
    if (!isMusicBrainzId(ownRelease))
        return track;

    return { ...track, album_id: ownRelease, album_artist: text(release?.album_artist_name) || undefined };
}

/** The track and its cover art's address; undefined without a title or a recording id. */
function readTrack(listed: JspfTrack | null): { track: Track; cover?: string } | undefined {
    const title = text(listed?.title);
    const id = recordingId(listed?.identifier);
    if (!listed || !title || !id)
        return undefined;

    const { artists, caa_id: coverId, caa_release_mbid: release } = listed.extension?.[TRACK_EXTENSION]?.additional_metadata ?? {};
    const credited = Array.isArray(artists) ? artists.map(artist => text(artist?.artist_credit_name)).filter(Boolean) : [];
    const albumId = isMusicBrainzId(release) ? release : undefined;

    return {
        track: {
            id,
            title,
            album: text(listed.album),
            // The whole credit ("A feat. B") stands in when the artists are not listed apart
            artists: credited.length > 0 ? credited : [text(listed.creator)].filter(Boolean),
            // The cover art's release, until onOwnRelease. 'unknown' keeps the album off the Lidarr list (missingLists)
            album_id: albumId ?? 'unknown',
            duration_ms: typeof listed.duration === 'number' ? listed.duration : undefined
        },
        cover: albumId && typeof coverId === 'number' && Number.isSafeInteger(coverId) ? `https://coverartarchive.org/release/${albumId}/${coverId}-500.jpg` : undefined
    };
}

/** The recording's MusicBrainz id from a track's identifier: the first uri of a list, or a bare uri. */
function recordingId(identifier: unknown) {
    const [uri]: unknown[] = [identifier].flat();
    const id = typeof uri === 'string' && uri.startsWith(RECORDING_URI) ? uri.slice(RECORDING_URI.length) : undefined;

    return isMusicBrainzId(id) ? id : undefined;
}
