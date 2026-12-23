import { MusicBrainzLookup } from '@spotify-to-plex/shared-types/musicbrainz/MusicBrainzLookup';
import { getMusicBrainzCache, type MusicBrainzAlbumCache } from '../cache/getMusicBrainzCache';
import { musicBrainzGet } from './utils/musicBrainzGet';
import { isTransientError } from './utils/isTransientError';
import { getMusicBrainzIdsByTextSearch } from './getMusicBrainzIdsByTextSearch';
import { needsThisRelease } from '../music/isOtherRecording';
import { getAppleMusicAlbumArtist } from '../applemusic/getAppleMusicAlbumArtist';
import { isAppleMusicId, isMusicBrainzId, isSpotifyId } from '../sources/ids';
import { savedAppleMusicStorefronts } from '../sources/savedAppleMusicStorefronts';

// MusicBrainz files an Apple Music album under addresses of each storefront's own: the Harmony link asks for this one
const DEFAULT_STOREFRONT = 'us';
const appleMusicStorefronts = () => [...new Set([DEFAULT_STOREFRONT, ...savedAppleMusicStorefronts()])];
// MusicBrainz's Various Artists: the artist it credits a compilation of several artists' tracks to
const VARIOUS_ARTISTS = '89ad4ac3-39f7-470e-963a-56509c546377';

/** A URL MusicBrainz has on file, with the releases linked to it */
type MusicBrainzUrl = {
    id: string;
    resource: string;
    relations: {
        type: string;
        'type-id': string;
        direction: string;
        'target-type': string;
        ended?: boolean;
        release?: {
            id: string;
            title: string;
            disambiguation: string;
            status: string | null;
            'status-id': string | null;
            date: string;
            country: string;
            barcode: string | null;
            packaging: string | null;
            'packaging-id': string | null;
        };
    }[];
};

/** Response from MusicBrainz URL API: for one address the URL itself, for several the ones on file */
type MusicBrainzUrlResponse = MusicBrainzUrl | { urls: MusicBrainzUrl[] };

/**
 * Response from MusicBrainz Release API
 */
type MusicBrainzReleaseResponse = {
    id: string;
    title: string;
    status?: string | null;
    'release-group': {
        id: string;
        title: string;
        'primary-type': string;
        'primary-type-id': string;
        'secondary-types': string[];
        'secondary-type-ids': string[];
        disambiguation: string;
        'first-release-date': string;
    };
    'artist-credit': {
        artist: {
            id: string;
            name: string;
            'sort-name': string;
        };
    }[];
};

/** The addresses MusicBrainz can hold the album under: Spotify's, or Apple Music's and then the iTunes Store's older ones, in the US storefront and in each saved Apple Music playlist's; none for any other id. */
function storeAddresses(albumId: unknown): string[] {
    if (isSpotifyId(albumId))
        return [`https://open.spotify.com/album/${albumId}`];

    if (!isAppleMusicId(albumId))
        return [];

    const storefronts = appleMusicStorefronts();

    return [...storefronts.map(storefront => `https://music.apple.com/${storefront}/album/${albumId}`), ...storefronts.map(storefront => `https://itunes.apple.com/${storefront}/album/id${albumId}`)];
}

/** Resolves the album through the store addresses MusicBrainz holds for it: none on file is no verdict on whether it has the release group under its name. */
function lookupByStoreUrl(addresses: string[]): Promise<MusicBrainzLookup> {
    return answered(async () => {
        if (addresses.length === 0)
            return { status: 'not-found' };

        const urlApiUrl = `https://musicbrainz.org/ws/2/url?${addresses.map(address => `resource=${address}`).join('&')}&fmt=json&inc=release-rels`;
        const { data } = await musicBrainzGet<MusicBrainzUrlResponse>(urlApiUrl);
        // The ones on file come in an order of MusicBrainz's own
        const urls = 'urls' in data ? addresses.flatMap(address => data.urls.filter(url => url.resource === address)) : [data];

        const linked = urls.flatMap(url => url.relations ?? []).filter(rel => rel.direction === 'backward' && rel['target-type'] === 'release' && rel.release);
        // A link that has ended no longer leads to its release: one that has not goes first
        const releaseId = (linked.find(rel => !rel.ended) ?? linked[0])?.release?.id;

        return releaseId ? lookupRelease(releaseId) : { status: 'not-found' };
    });
}

/** The release as MusicBrainz has it now: its id, group and artist, and whether no other release of the group will do. */
async function lookupRelease(askedId: string): Promise<MusicBrainzLookup> {
    const releaseApiUrl = `https://musicbrainz.org/ws/2/release/${askedId}?inc=release-groups+artist-credits&fmt=json`;
    const releaseResponse = await musicBrainzGet<MusicBrainzReleaseResponse>(releaseApiUrl);

    // MusicBrainz's own id for it, the one Lidarr lists: the asked id can be an older one, or in another case
    const { id: releaseId, 'release-group': releaseGroup, 'artist-credit': credits } = releaseResponse.data;
    const artistId = credits?.[0]?.artist?.id;
    if (!releaseGroup?.id || !artistId)
        return { status: 'not-found' };

    return { status: 'found', releaseGroupId: releaseGroup.id, artistId, releaseId, releaseRequired: needsThisRelease(releaseResponse.data, releaseGroup.title) };
}

/** Asks by the id itself: a Spotify or Apple Music id through the album's addresses there, a MusicBrainz release id as that release. */
async function lookupByAlbumId(albumId: string): Promise<MusicBrainzLookup> {
    const found = isMusicBrainzId(albumId) ? await answered(() => lookupRelease(albumId)) : await lookupByStoreUrl(storeAddresses(albumId));

    return found.status === 'found' ? keptFor(albumId, found) : found;
}

type ByNames = { found: MusicBrainzLookup; complete: boolean };

/** By the listing's names; an Apple Music album these miss is asked for once more under the artist Apple names for the album itself, when that is another. Not `complete` when Apple did not answer: that search was never made. */
async function lookupByNames(albumId: string, artistName: string, albumName: string): Promise<ByNames> {
    const found = await getMusicBrainzIdsByTextSearch(artistName, albumName);
    if (found.status !== 'not-found' || !isAppleMusicId(albumId))
        return { found, complete: true };

    const apple = await getAppleMusicAlbumArtist(albumId, appleMusicStorefronts());
    if (!apple.artist || apple.artist.toLowerCase() === artistName.toLowerCase())
        return { found, complete: apple.answered };

    const byAlbumArtist = await getMusicBrainzIdsByTextSearch(apple.artist, albumName);
    // Under Various Artists the title alone decides, and another compilation of that title would fit as well
    const byTitleAlone = byAlbumArtist.status === 'found' && byAlbumArtist.artistId === VARIOUS_ARTISTS;

    return { found: byTitleAlone ? found : byAlbumArtist, complete: true };
}

async function answered(ask: () => Promise<MusicBrainzLookup>): Promise<MusicBrainzLookup> {
    try {
        return await ask();
    } catch (error: unknown) {
        // A 404 is the ordinary case for a lookup by one address: it is not on file
        return isTransientError(error) ? { status: 'unavailable' } : { status: 'not-found' };
    }
}

export type GetMusicBrainzIdsOptions = {
    /** Bypass a recent cached miss, e.g. for an album just imported with Harmony. */
    recheckMiss?: boolean;
    /** The MusicBrainz release another source listed the album by: asked when the album's own id finds nothing. */
    otherReleaseId?: string;
};

/** Asks MusicBrainz which group holds the album's cached release now, and caches that; keeps the entry when it cannot say. */
export async function recheckMusicBrainzRelease(spotifyAlbumId: string) {
    const releaseId = getMusicBrainzCache().get(spotifyAlbumId)?.musicbrainz_release_id;
    if (!releaseId)
        return;

    const found = await answered(() => lookupRelease(releaseId));
    if (found.status === 'found')
        getMusicBrainzCache().add(cacheEntry(spotifyAlbumId, keptFor(spotifyAlbumId, found)));
}

/** The album's MusicBrainz release group and artist: from the cache, else by its id, else by the release another source listed it by, else by its names. */
export async function getMusicBrainzIds(spotifyAlbumId: string, artistName?: string, albumName?: string, options: GetMusicBrainzIdsOptions = {}): Promise<MusicBrainzLookup> {
    const cache = getMusicBrainzCache();

    const cached = cache.get(spotifyAlbumId);
    if (cached)
        return isComplete(cached) ? fromCache(cached) : fillRelease(cache, cached);

    if (!options.recheckMiss && cache.hasRecentMiss(spotifyAlbumId))
        return { status: 'not-found' };

    let direct = await lookupByAlbumId(spotifyAlbumId);
    if (direct.status === 'not-found' && options.otherReleaseId)
        direct = await lookupByAlbumId(options.otherReleaseId);

    if (direct.status === 'found') {
        cache.add(cacheEntry(spotifyAlbumId, direct));

        return direct;
    }

    if (direct.status === 'unavailable')
        return direct;

    // The lookup by id finding nothing is not the answer, and the norm for a Spotify
    // id - only the name search can say the release group is genuinely absent
    if (!artistName || !albumName)
        return { status: 'not-found' };

    return cacheByNames(cache, spotifyAlbumId, await lookupByNames(spotifyAlbumId, artistName, albumName));
}

type Found = Extract<MusicBrainzLookup, { status: 'found' }>;

/** Under any album id but Spotify's, the release is kept only when no other will do: only Spotify's edition is one to pin. */
function keptFor(albumId: string, found: Found): Found {
    if (isSpotifyId(albumId) || found.releaseRequired)
        return found;

    return { status: 'found', releaseGroupId: found.releaseGroupId, artistId: found.artistId };
}

function fromCache(cached: MusicBrainzAlbumCache): Found {
    return {
        status: 'found',
        releaseGroupId: cached.musicbrainz_release_group_id,
        artistId: cached.musicbrainz_artist_id,
        releaseId: cached.musicbrainz_release_id ?? undefined,
        releaseRequired: !!cached.musicbrainz_release_required
    };
}

// No release field, or a release with no flag: cached before they were kept
function isComplete(cached: MusicBrainzAlbumCache) {
    return cached.musicbrainz_release_id === null || (cached.musicbrainz_release_id !== undefined && cached.musicbrainz_release_required !== undefined);
}

function cacheEntry(spotifyAlbumId: string, found: Found) {
    return {
        spotify_album_id: spotifyAlbumId,
        musicbrainz_release_group_id: found.releaseGroupId,
        musicbrainz_artist_id: found.artistId,
        musicbrainz_release_id: found.releaseId ?? null,
        musicbrainz_release_required: !!found.releaseRequired
    };
}

/** Caches what the search by names found under the album's id; a miss only when that search was complete. */
function cacheByNames(cache: ReturnType<typeof getMusicBrainzCache>, albumId: string, { found, complete }: ByNames): MusicBrainzLookup {
    if (found.status === 'found') {
        cache.add(cacheEntry(albumId, found));
    } else if (found.status === 'not-found' && complete) {
        cache.addMiss(albumId);
    }

    return found;
}

/** An entry cached before releases or their flag were kept: MusicBrainz fills them in. */
async function fillRelease(cache: ReturnType<typeof getMusicBrainzCache>, cached: MusicBrainzAlbumCache): Promise<MusicBrainzLookup> {
    const releaseId = cached.musicbrainz_release_id;
    let direct = await lookupByStoreUrl(storeAddresses(cached.spotify_album_id));
    // With no URL on file, the release itself still says whether it is another recording: a name search would not
    if (direct.status === 'not-found' && releaseId)
        direct = await answered(() => lookupRelease(releaseId));

    // Left unfilled for the next run: the cached mapping cannot say whether a release must be pinned
    if (direct.status === 'unavailable')
        return direct;

    const found = direct.status === 'found' ? direct : fromCache(cached);
    cache.add(cacheEntry(cached.spotify_album_id, found));

    return found;
}
