// Only a credit: "feat." or "featuring" in any case, and "ft." in lower case only, so "Ft. Worth" stays.
// A bare "feat" counts only in brackets, so "Undefeated" and "Little Feat" keep their names
const CREDIT = /\s(?:feat\.|featuring\b).*$/i;
const SHORT_CREDIT = /\sft\..*$/;
const BRACKETED_CREDIT = /\s*[([]\s*(?:feat|ft|featuring)\b.*$/i;

const TITLE_CREDIT = /\s*(?:\((?:feat|ft|featuring)\b[^)]*\)|\[(?:feat|ft|featuring)\b[^\]]*])/gi;

/** A title without the guests it names in brackets: "Song (feat. X) - Live" is "Song - Live". */
export const withoutGuests = (title: string) => title.replace(TITLE_CREDIT, '');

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
