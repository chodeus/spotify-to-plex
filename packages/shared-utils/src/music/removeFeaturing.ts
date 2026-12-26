// Only a credit: "feat." or "featuring" in any case, and "ft." in lower case only, so "Ft. Worth" stays.
// A bare "feat" counts only in brackets, so "Undefeated" and "Little Feat" keep their names
const CREDIT = /\s(?:feat\.|featuring\b).*$/i;
const SHORT_CREDIT = /\sft\..*$/;
const BRACKETED_CREDIT = /\s*[([]\s*(?:feat|ft|featuring)\b.*$/i;

// Up to a bracket or a dash: a version may stand behind the credit
const bareCredit = (credit: string, flags: string) => new RegExp(String.raw`\s(?:[–—-]\s)?(?:${credit})[^()[\]]*?(?=\s[–—-]\s|\s?[()[\]]|$)`, flags);
const TITLE_CREDITS = [
    /\s*(?:\(\s*(?:feat|ft|featuring)\b[^)]*\)|\[\s*(?:feat|ft|featuring)\b[^\]]*])/gi,
    bareCredit(String.raw`feat\.|featuring\b`, 'gi'),
    bareCredit(String.raw`ft\.`, 'g')
];
const VERSION_AT_END = /\b(?:remix|mix|edit|version|live)[)\]]?$/i;

/** A title without the guests it names, unless the credit names a version too: "Song (feat. X) - Live" is "Song - Live". */
export const withoutGuests = (title: string) => TITLE_CREDITS.reduce(
    (rest, credit) => rest.replace(credit, part => (VERSION_AT_END.test(part) ? part : '')),
    title
);

/** Whether a title or an artist names guests, in brackets or not. */
export const namesGuests = (name: string) => [BRACKETED_CREDIT, CREDIT, SHORT_CREDIT].some(credit => credit.test(name));

export function removeFeaturing(result = "") {
    let trimmed = result.replace(BRACKETED_CREDIT, '')
        .replace(CREDIT, '')
        .replace(SHORT_CREDIT, '');

    if (trimmed.indexOf('(') > -1)
        trimmed = trimmed.slice(0, Math.max(0, trimmed.indexOf('(')));

    return trimmed.trimEnd();
}
