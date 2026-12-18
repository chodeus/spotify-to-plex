import { albumBaseTitle } from './albumBaseTitle';
import { foldedWords } from './foldedWords';

const folded = (title: string) => foldedWords(albumBaseTitle(title).replace(/&/g, ' and '));

/** Whether two album titles match once edition labels, case, accents and punctuation are set aside, "&" read as "and". */
export function sameBaseTitle(a: string, b: string) {
    return folded(a) === folded(b);
}

/** Whether a release is another recording than its group's title, such as a remix in the original single's group ("Fame (2009)" counts). */
export function isOtherRecording(releaseTitle: string, groupTitle: string) {
    return !sameBaseTitle(releaseTitle, groupTitle);
}
