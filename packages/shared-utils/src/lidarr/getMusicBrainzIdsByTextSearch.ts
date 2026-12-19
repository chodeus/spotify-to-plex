import { MusicBrainzTextSearchResponse } from '@spotify-to-plex/shared-types/musicbrainz/MusicBrainzTextSearchResponse';
import { MusicBrainzReleaseSearchResponse } from '@spotify-to-plex/shared-types/musicbrainz/MusicBrainzReleaseSearchResponse';
import { MusicBrainzLookup } from '@spotify-to-plex/shared-types/musicbrainz/MusicBrainzLookup';
import { albumBaseTitle } from '../music/albumBaseTitle';
import { needsThisRelease, sameBaseTitle } from '../music/isOtherRecording';
import { musicBrainzGet } from './utils/musicBrainzGet';
import { validateMusicBrainzMatch } from './validateMusicBrainzMatch';

// Enough candidates to get past a stronger-scoring wrong answer. The right
// release group is regularly not the top hit: searching "Billy Idol New Wave
// Hits Of The 80s" ranks the self-titled "Billy Idol" first
const SEARCH_LIMIT = 10;

/** A release group or release from a search, in the shape the match reads. */
type Candidate = {
    releaseGroupId: string;
    // Releases only: the release, its status and its group's title
    releaseId?: string;
    status?: string | null;
    groupTitle?: string;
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
        status: release.status ?? null,
        groupTitle: release['release-group']?.title,
        title: release.title,
        credits: release['artist-credit'],
        secondaryTypes: release['release-group']?.['secondary-types']
    }));
}

function isAlbum(candidate: Candidate, artistName: string, albumName: string) {
    const credits = candidate.credits ?? [];
    if (!candidate.releaseGroupId || !credits[0]?.artist?.id)
        return false;

    const mbArtistNames = credits.flatMap(credit => [credit.name, credit.artist?.name]).filter(name => !!name);

    return validateMusicBrainzMatch(artistName, albumName, mbArtistNames, candidate.title || '', candidate.secondaryTypes ?? []);
}

/** The best candidate that is the album and its rank: an exact title before a near one, then an Official release; 0 is an exact group or Official release. */
function bestMatch(candidates: Candidate[], artistName: string, albumName: string): { found: MusicBrainzLookup; rank: number } | undefined {
    const rankOf = (candidate: Candidate) => (sameBaseTitle(candidate.title, albumName) ? 0 : 2) + (candidate.releaseId && candidate.status !== 'Official' ? 1 : 0);
    const [best] = candidates.filter(candidate => isAlbum(candidate, artistName, albumName)).sort((a, b) => rankOf(a) - rankOf(b));
    const artistId = best?.credits?.[0]?.artist?.id;
    if (!best || !artistId)
        return undefined;

    const rank = rankOf(best);
    // An edition (its group's own title) or a pseudo-release (a translated one): any release of the group will do
    if (!best.releaseId || !needsThisRelease(best, best.groupTitle ?? best.title))
        return { found: { status: 'found', releaseGroupId: best.releaseGroupId, artistId }, rank };

    return { found: { status: 'found', releaseGroupId: best.releaseGroupId, artistId, releaseId: best.releaseId, releaseRequired: true }, rank };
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

    let kept: { found: MusicBrainzLookup; rank: number } | undefined;

    for (const [search, query] of searches) {
        let candidates;
        try {
            candidates = await search(query);
        } catch (_e: unknown) {
            // A MusicBrainz that errored told us nothing - saying "not found"
            // here would cache an outage as a permanent miss
            return { status: 'unavailable' };
        }

        const match = bestMatch(candidates, artistName, albumName);
        // Anything but an exact group or Official release waits on the later searches: one may hold it, such as a remix filed as a release
        if (match?.rank === 0)
            return match.found;

        if (match && (!kept || match.rank < kept.rank))
            kept = match;
    }

    return kept?.found ?? { status: 'not-found' };
}
