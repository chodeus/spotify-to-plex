import { MusicBrainzLookup } from '@spotify-to-plex/shared-types/musicbrainz/MusicBrainzLookup';
import { getMusicBrainzCache, type MusicBrainzAlbumCache } from '../cache/getMusicBrainzCache';
import { musicBrainzGet } from './utils/musicBrainzGet';
import { isTransientError } from './utils/isTransientError';
import { getMusicBrainzIdsByTextSearch } from './getMusicBrainzIdsByTextSearch';
import { needsThisRelease } from '../music/isOtherRecording';
import { isMusicBrainzId, isSpotifyId } from '../sources/ids';

/**
 * Response from MusicBrainz URL API
 */
type MusicBrainzUrlResponse = {
    id: string;
    resource: string;
    relations: {
        type: string;
        'type-id': string;
        direction: string;
        'target-type': string;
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

/**
 * Resolve the album through the Spotify URL MusicBrainz holds for it, when it
 * holds one. Most albums have no such relation, which is not a verdict on
 * whether MusicBrainz has the release group under its name.
 */
function lookupBySpotifyUrl(spotifyAlbumId: string): Promise<MusicBrainzLookup> {
    return answered(async () => {
        const urlApiUrl = `https://musicbrainz.org/ws/2/url?resource=https://open.spotify.com/album/${spotifyAlbumId}&fmt=json&inc=release-rels`;
        const urlResponse = await musicBrainzGet<MusicBrainzUrlResponse>(urlApiUrl);

        const releaseRelation = urlResponse.data.relations?.find(
            rel => rel.direction === 'backward' && rel['target-type'] === 'release' && rel.release
        );

        if (!releaseRelation?.release)
            return { status: 'not-found' };

        return lookupRelease(releaseRelation.release.id);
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

/** Asks by the id itself: a Spotify id through its album URL, a MusicBrainz release id as that release. */
async function lookupByAlbumId(albumId: string): Promise<MusicBrainzLookup> {
    if (isSpotifyId(albumId))
        return lookupBySpotifyUrl(albumId);

    // Any other id, such as Apple Music's, has no lookup of its own here
    if (!isMusicBrainzId(albumId))
        return { status: 'not-found' };

    const found = await answered(() => lookupRelease(albumId));

    return found.status === 'found' ? keptFor(albumId, found) : found;
}

async function answered(ask: () => Promise<MusicBrainzLookup>): Promise<MusicBrainzLookup> {
    try {
        return await ask();
    } catch (error: unknown) {
        // A 404 is the ordinary case for the URL lookup: no Spotify URL is on file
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

    const found = await getMusicBrainzIdsByTextSearch(artistName, albumName);
    if (found.status === 'found') {
        cache.add(cacheEntry(spotifyAlbumId, found));
    } else if (found.status === 'not-found') {
        cache.addMiss(spotifyAlbumId);
    }

    return found;
}

type Found = Extract<MusicBrainzLookup, { status: 'found' }>;

/** Under an album id that is a MusicBrainz release id, the release is kept only when no other will do: ListenBrainz's pick is no edition to pin. */
function keptFor(albumId: string, found: Found): Found {
    if (!isMusicBrainzId(albumId) || found.releaseRequired)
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

/** An entry cached before releases or their flag were kept: MusicBrainz fills them in. */
async function fillRelease(cache: ReturnType<typeof getMusicBrainzCache>, cached: MusicBrainzAlbumCache): Promise<MusicBrainzLookup> {
    const releaseId = cached.musicbrainz_release_id;
    let direct = await lookupBySpotifyUrl(cached.spotify_album_id);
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
