import { albumBaseTitle } from './albumBaseTitle';
import { foldedWords } from './foldedWords';

const folded = (title: string) => foldedWords(albumBaseTitle(title).replace(/&/g, ' and '));

const joined = (title: string) => folded(title.replace(/(?<=\p{L}\p{M}*)['`´ʼ‘’](?=\p{L})/gu, ''));

/** Whether two album titles match once edition labels, case, accents and punctuation are set aside, "&" read as "and". */
export function sameBaseTitle(a: string, b: string) {
    // An apostrophe splits its word or joins it: "Rock'n'Roll" is "Rock 'n' Roll", and "Y'all" is "Yall"
    return folded(a) === folded(b) || joined(a) === joined(b);
}

/** Whether a release is another recording than its group's title, such as a remix in the original single's group ("Fame (2009)" counts). */
export function isOtherRecording(releaseTitle: string, groupTitle: string) {
    return !sameBaseTitle(releaseTitle, groupTitle);
}

/** Whether no other release of its group will do: another recording, and not a pseudo-release (a translated title). */
export function needsThisRelease(release: { title: string; status?: string | null }, groupTitle: string) {
    return release.status !== 'Pseudo-Release' && isOtherRecording(release.title, groupTitle);
}
