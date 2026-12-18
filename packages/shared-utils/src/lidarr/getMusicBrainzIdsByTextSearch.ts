import { MusicBrainzTextSearchResponse } from '@spotify-to-plex/shared-types/musicbrainz/MusicBrainzTextSearchResponse';
import { MusicBrainzReleaseSearchResponse } from '@spotify-to-plex/shared-types/musicbrainz/MusicBrainzReleaseSearchResponse';
import { MusicBrainzLookup } from '@spotify-to-plex/shared-types/musicbrainz/MusicBrainzLookup';
import { albumBaseTitle } from '../music/albumBaseTitle';
import { musicBrainzGet } from './utils/musicBrainzGet';
import { validateMusicBrainzMatch } from './validateMusicBrainzMatch';

// Enough candidates to get past a stronger-scoring wrong answer. The right
// release group is regularly not the top hit: searching "Billy Idol New Wave
// Hits Of The 80s" ranks the self-titled "Billy Idol" first
const SEARCH_LIMIT = 10;

/** A release group or release from a search, in the shape the match reads. */
type Candidate = {
    releaseGroupId: string;
    releaseId?: string;
    title: string;
    credits: MusicBrainzTextSearchResponse['release-groups'][number]['artist-credit'];
    secondaryTypes?: string[];
};

// Lucene syntax characters, which would otherwise change what the query means
function escapeLucene(value: string) {
    return value.replace(/[!"#$%&'()*+:;<=>?@[\\\]^{|}~-]/g, String.raw`\$&`);
}

function searchUrl(entity: 'release-group' | 'release', query: string) {
    return `https://musicbrainz.org/ws/2/${entity}/?query=${encodeURIComponent(query)}&fmt=json&limit=${SEARCH_LIMIT}`;
}

async function searchReleaseGroups(query: string): Promise<Candidate[]> {
    const { data } = await musicBrainzGet<MusicBrainzTextSearchResponse>(searchUrl('release-group', query));

    return (data['release-groups'] ?? []).map(group => ({
        releaseGroupId: group.id,
        title: group.title,
        credits: group['artist-credit'],
        secondaryTypes: group['secondary-types']
    }));
}

async function searchReleases(query: string): Promise<Candidate[]> {
    const { data } = await musicBrainzGet<MusicBrainzReleaseSearchResponse>(searchUrl('release', query));

    return (data.releases ?? []).map(release => ({
        releaseGroupId: release['release-group']?.id,
        releaseId: release.id,
        title: release.title,
        credits: release['artist-credit'],
        secondaryTypes: release['release-group']?.['secondary-types']
    }));
}

function firstMatch(candidates: Candidate[], artistName: string, albumName: string): MusicBrainzLookup | undefined {
    for (const candidate of candidates) {
        const credits = candidate.credits ?? [];
        const artistId = credits[0]?.artist?.id;
        if (!candidate.releaseGroupId || !artistId)
            continue;

        const mbArtistNames = credits.flatMap(credit => [credit.name, credit.artist?.name]).filter(name => !!name);
        if (validateMusicBrainzMatch(artistName, albumName, mbArtistNames, candidate.title || '', candidate.secondaryTypes ?? []))
            return { status: 'found', releaseGroupId: candidate.releaseGroupId, artistId, releaseId: candidate.releaseId };
    }

    return undefined;
}

/**
 * Get MusicBrainz IDs using text search (fallback method)
 * Uses artist and album names to search MusicBrainz
 */
export async function getMusicBrainzIdsByTextSearch(artistName: string, albumName: string): Promise<MusicBrainzLookup> {
    // Fielded first so the words land in the right fields; the loose query is a second chance.
    // Labels stay out: no release group is titled "Bugatti (Explicit Version)"
    const albumTitle = albumBaseTitle(albumName);
    const fielded = (field: string) => `artist:"${escapeLucene(artistName)}" AND ${field}:"${escapeLucene(albumTitle)}"`;
    const loose = `${artistName} ${albumTitle}`;
    // Releases last: MusicBrainz may file a remix or instrumental single as a release in the original single's group, under the original's title
    const searches: [(query: string) => Promise<Candidate[]>, string][] = [
        [searchReleaseGroups, fielded('releasegroup')],
        [searchReleaseGroups, loose],
        [searchReleases, fielded('release')],
        [searchReleases, loose]
    ];

    for (const [search, query] of searches) {
        let candidates;
        try {
            candidates = await search(query);
        } catch (_e: unknown) {
            // A MusicBrainz that errored told us nothing - saying "not found"
            // here would cache an outage as a permanent miss
            return { status: 'unavailable' };
        }

        const found = firstMatch(candidates, artistName, albumName);
        if (found)
            return found;
    }

    return { status: 'not-found' };
}
