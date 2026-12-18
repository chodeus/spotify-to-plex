import { albumBaseTitle } from './albumBaseTitle';
import { foldedWords } from './foldedWords';

const folded = (title: string) => foldedWords(albumBaseTitle(title).replace(/&/g, ' and '));

/**
 * Whether a release is another recording than its release group's title, such as a remix MusicBrainz files in the
 * original single's group. A kept year bracket counts too: "Fame (2009)" in the group "Fame".
 */
export function isOtherRecording(releaseTitle: string, groupTitle: string) {
    return folded(releaseTitle) !== folded(groupTitle);
}
