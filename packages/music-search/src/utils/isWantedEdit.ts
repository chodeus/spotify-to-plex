import { durationsAgree } from '@spotify-to-plex/shared-utils/music/durationSimilarity';
import { Track } from '../types/Track';
import { compareVersions, sharesAnAct, titleName } from './compareVersions';

/** The candidate is the wanted track in the wanted edit: the same act, name, version and length. */
export function isWantedEdit(wanted: Pick<Track, 'title' | 'originalTitle' | 'artist' | 'artists' | 'duration_ms'>, candidate: Pick<Track, 'title' | 'originalTitle' | 'artist' | 'duration_ms'>) {
    const title = wanted.originalTitle ?? wanted.title;
    const credits = wanted.artists ?? [wanted.artist];
    // A title of nothing but punctuation reduces to '', which would make every such pair one name
    const name = titleName(title);

    // A filter may not ask for the artist ("title:contains"), so another act's same-named copy can reach here
    return sharesAnAct(candidate.artist, credits)
        && name !== ''
        && name === titleName(candidate.title)
        && durationsAgree(wanted.duration_ms, candidate.duration_ms)
        && compareVersions(candidate.originalTitle ?? candidate.title, title, credits).match;
}
