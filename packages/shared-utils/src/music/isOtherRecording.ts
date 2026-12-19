import { albumBaseTitle } from './albumBaseTitle';
import { foldedWords } from './foldedWords';

const folded = (title: string) => foldedWords(albumBaseTitle(title).replace(/&/g, ' and '));

/** Whether a release is another recording than its group's title, such as a remix in the original single's group ("Fame (2009)" counts). */
export function isOtherRecording(releaseTitle: string, groupTitle: string) {
    return folded(releaseTitle) !== folded(groupTitle);
}
