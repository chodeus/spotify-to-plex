import axios from 'axios';
import { describeHttpError } from '@spotify-to-plex/http-client/describeHttpError';
import { httpStatusOf } from '@spotify-to-plex/http-client/httpStatusOf';
import type { GetSpotifyPlaylist } from '@spotify-to-plex/shared-types/spotify/GetSpotifyPlaylist';
import type { Track } from '@spotify-to-plex/shared-types/spotify/Track';
import { isAppleMusicId } from '../sources/ids';
import { readTracks } from '../sources/readTracks';
import { text } from '../sources/text';

const STOREFRONT = /^[a-z]{2}$/;
const PLAYLIST_ID = /^pl\.[\dA-Za-z-]+$/;
// The data Apple's page carries for its own script; as in a browser, it ends at the first "</script>"
const SERVER_DATA = /\sid="serialized-server-data"[^>]*>(.*?)<\/script>/s;
// Apple names a single or an EP as an album with this ending
const RELEASE_KIND = / - (?:Single|EP)$/;

// Apple leaves out or nulls a field it has no value for, so each one is checked where it is read
type Descriptor = { kind?: unknown; identifiers?: { storeAdamID?: unknown } | null } | null;
type Link = { title?: unknown; segue?: { destination?: { contentDescriptor?: Descriptor } | null } | null } | null;
type Artwork = { dictionary?: { url?: unknown } | null } | null;
type Row = { title?: unknown; artistName?: unknown; duration?: unknown; contentDescriptor?: Descriptor; subtitleLinks?: unknown; tertiaryLinks?: unknown; artwork?: Artwork } | null;
type Header = { title?: unknown; subtitleLinks?: unknown; artwork?: Artwork; trackCount?: unknown } | null;
type Section = { itemKind?: unknown; items?: unknown } | null;
type ServerData = { data?: ({ data?: { sections?: unknown; nextIntent?: unknown } | null } | null)[] | null } | null;

const list = <T>(value: unknown): T[] => Array.isArray(value) ? value : [];

/** A public Apple Music playlist in the shape of a Spotify one, read from its web page. A failed read throws; the track list is empty only when the page lists no tracks. */
export async function getAppleMusicPlaylist(storefront: string, id: string): Promise<GetSpotifyPlaylist> {
    if (!STOREFRONT.test(storefront) || !PLAYLIST_ID.test(id))
        throw new Error(`Not an Apple Music playlist: ${storefront}/${id}`);

    const { header, rows, more } = pageParts(await request(storefront, id), id);
    // A cut list would be synced as a playlist that lost the rest of its tracks
    if (more)
        throw new Error(`Apple Music playlist ${id} is too long to read: its public page lists ${rows.length} of its tracks and leaves out the rest`);

    const read = readTracks(rows, readTrack, { source: 'Apple Music', trackId: 'song id', playlist: id });
    const counted = typeof header.trackCount === 'number' ? header.trackCount : 0;
    const short = `Apple Music counts ${counted} tracks in playlist ${id}, and its page lists ${rows.length}`;
    // Not one row under a count of some is a failed read: an empty list would be recorded as a sync with nothing missing
    if (counted > 0 && rows.length === 0)
        throw new Error(short);

    if (counted > rows.length)
        console.log(short);

    return {
        type: 'spotify-playlist',
        source: 'applemusic',
        id,
        title: text(header.title),
        owner: text(list<Link>(header.subtitleLinks)[0]?.title),
        image: artworkUrl(header.artwork) ?? read[0]?.cover ?? '',
        tracks: read.map(({ track }) => track)
    };
}

async function request(storefront: string, id: string): Promise<unknown> {
    try {
        const { data } = await axios.get<unknown>(`https://music.apple.com/${storefront}/playlist/${id}`, { responseType: 'text', timeout: 30_000 });

        return data;
    } catch (error) {
        if (httpStatusOf(error) === 404)
            throw new Error(`Apple Music shows no public playlist ${id} in its "${storefront}" storefront: it may be private or deleted`);

        throw new Error(`Apple Music could not be read for playlist ${id}: ${describeHttpError(error)}`);
    }
}

/** The playlist's header, its track rows and whether the page says that more tracks follow them; it throws for a page with no titled header or no track list. */
function pageParts(page: unknown, id: string) {
    const inner = serverData(page)?.data?.[0]?.data;
    const sections = list<Section>(inner?.sections);
    const [header] = list<Header>(sections.find(section => section?.itemKind === 'containerDetailHeaderLockup')?.items);
    const rows = sections.find(section => section?.itemKind === 'trackLockup')?.items;
    if (!header || !text(header.title) || !Array.isArray(rows))
        throw new Error(`Apple Music's page for playlist ${id} holds no playlist where one is expected: its format may have changed`);

    const listed: Row[] = rows;

    return { header, rows: listed, more: inner?.nextIntent != null };
}

/** The data in the page's script tag; undefined for a page without the tag or with other text than JSON in it. */
function serverData(page: unknown): ServerData | undefined {
    const raw = typeof page === 'string' ? SERVER_DATA.exec(page)?.[1] : undefined;
    if (raw === undefined)
        return undefined;

    try {
        const data: ServerData = JSON.parse(raw);

        return data;
    } catch {
        return undefined;
    }
}

/** The track and its cover art's address; undefined without a title or a song id. */
function readTrack(row: Row): { track: Track; cover?: string } | undefined {
    const title = text(row?.title);
    const id = adamId(row?.contentDescriptor, 'song');
    if (!row || !title || !id)
        return undefined;

    const [albumLink] = list<Link>(row.tertiaryLinks);
    const artists = list<Link>(row.subtitleLinks).flatMap(link => text(link?.title) || []);

    return {
        track: {
            id,
            title,
            album: text(albumLink?.title).replace(RELEASE_KIND, ''),
            // The whole credit ("A & B") stands in when the artists are not listed apart
            artists: artists.length > 0 ? artists : [text(row.artistName)].filter(Boolean),
            // 'unknown' keeps the album off the Lidarr list (missingLists)
            album_id: adamId(albumLink?.segue?.destination?.contentDescriptor, 'album') ?? 'unknown',
            duration_ms: typeof row.duration === 'number' ? row.duration : undefined
        },
        cover: artworkUrl(row.artwork)
    };
}

/** The id of the song or album a descriptor names; undefined when it names another kind or its id is no Apple Music id. */
function adamId(descriptor: Descriptor | undefined, kind: 'album' | 'song') {
    const id = descriptor?.kind === kind ? descriptor.identifiers?.storeAdamID : undefined;

    return isAppleMusicId(id) ? id : undefined;
}

/** A 500 px JPEG's address from an artwork's template. */
function artworkUrl(artwork: Artwork | undefined) {
    const template = artwork?.dictionary?.url;

    return typeof template === 'string' ? template.replaceAll(/\{[hw]\}/g, '500').replace('{f}', 'jpg') : undefined;
}
