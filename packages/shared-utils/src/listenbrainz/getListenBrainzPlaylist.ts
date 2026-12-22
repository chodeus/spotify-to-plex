import axios from 'axios';
import { describeHttpError } from '@spotify-to-plex/http-client/describeHttpError';
import { httpStatusOf } from '@spotify-to-plex/http-client/httpStatusOf';
import type { GetSpotifyPlaylist } from '@spotify-to-plex/shared-types/spotify/GetSpotifyPlaylist';
import type { Track } from '@spotify-to-plex/shared-types/spotify/Track';
import { USER_AGENT } from '../lidarr/utils/musicBrainzGet';
import { isMusicBrainzId } from '../musicbrainz/importLinks';

const TRACK_EXTENSION = 'https://musicbrainz.org/doc/jspf#track';
const RECORDING_URI = 'https://musicbrainz.org/recording/';
const REQUEST_TIMEOUT_MS = 30_000;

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

const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';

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

    return {
        type: 'spotify-playlist',
        source: 'listenbrainz',
        id,
        title: text(playlist.title),
        owner: text(playlist.creator),
        image: read.find(({ cover }) => cover)?.cover ?? '',
        tracks: read.map(({ track }) => track)
    };
}

async function request(id: string) {
    try {
        const response = await axios.get<Jspf | undefined>(`https://api.listenbrainz.org/1/playlist/${id}`, { headers: { 'User-Agent': USER_AGENT }, timeout: REQUEST_TIMEOUT_MS });

        return response.data;
    } catch (error) {
        if (httpStatusOf(error) === 404)
            throw new Error(`ListenBrainz has no public playlist ${id}: it may be private or deleted`);

        throw new Error(`ListenBrainz could not be read for playlist ${id}: ${describeHttpError(error)}`);
    }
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
            // 'unknown' keeps the album off the Lidarr list (missingLists)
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
