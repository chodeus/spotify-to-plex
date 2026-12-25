import { durationsDiffer } from '@spotify-to-plex/shared-utils/music/durationSimilarity';
import { foldedWords } from '@spotify-to-plex/shared-utils/music/foldedWords';
import { Track } from '../types/Track';
import { titleName, withoutWords } from './compareVersions';

/** At another length, the candidate's name puts words in front of the wanted name ("Other Paper Lanterns"), or is only the qualifier behind it. */
export function namesAnotherSong(wanted: Pick<Track, 'title' | 'originalTitle' | 'duration_ms'>, candidate: Pick<Track, 'title' | 'duration_ms'>, filterOutWords: string[] = []) {
    if (!durationsDiffer(wanted.duration_ms, candidate.duration_ms))
        return false;

    // Noise words are no part of a name: a filtered query reads "Paper Lanterns Radio Edit" as "paper lanterns"
    const nameOf = (title: string) => titleName(withoutWords(title, filterOutWords));
    const wantedTitle = wanted.originalTitle ?? wanted.title;
    const name = nameOf(wantedTitle);
    const candidateName = nameOf(candidate.title);
    const contains = (text: string, part: string, from = 0) => ` ${text} `.includes(` ${part} `, from);

    // From index 1: words after the name may be an edit a tag writes without brackets ("Paper Lanterns Radio Edit")
    if (contains(candidateName, name, 1))
        return true;

    return contains(foldedWords(wantedTitle), candidateName) && !contains(name, candidateName) && !contains(candidateName, name);
}
