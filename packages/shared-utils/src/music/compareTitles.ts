import stringSimilarity from 'string-similarity-js';
import { createSearchString } from './createSearchString';
import { hasWords } from './foldedWords';
import { numbersDiffer } from './titleNumbers';

const OTHER_SCRIPT = /(?!\p{Script=Latin})\p{L}/u;
// By their base letters alone, "ハート" would be "バード" and "ขาว" would be "ข้าว"
const MARKS_COUNT = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
const BRACKET = /[([（［【][^)\]）］】]*[)\]）］】]/g;

/** A Latin name without its reading in another script beside it: "BTS (방탄소년단)" is "BTS". */
function withoutReading(name: string) {
    const rest = name.replace(BRACKET, part => (OTHER_SCRIPT.test(part) && !/[\p{Script=Latin}\d]/u.test(part) ? '' : part));

    return OTHER_SCRIPT.test(rest) || !rest.trim() ? name : rest;
}

/** Both names as they are compared. */
function searchStrings(names: [string, string]) {
    const latin = names.map(name => createSearchString(name)) as [string, string];
    // With one name in Latin only, the Latin part decides, unless it is one letter: "4" is not "第4集"
    if (!names.every(name => OTHER_SCRIPT.test(name)) && latin.every(name => name.length > 1))
        return latin;

    const full = names.map(name => createSearchString(name, true)) as [string, string];

    // Nothing left to compare in one of them ("+", "桜" beside "="): only the same name is a match
    return full.every(Boolean) ? full : names.map(name => name.toLowerCase().trim()) as [string, string];
}

export function compareTitles(a?: string, b?: string, twoWayContain: boolean = false) {
    if (!a || !b)
        return { match: false, contains: false, similarity: 0 }

    const otherNumber = numbersDiffer(a, b);
    // A bracket may hold the volume: "Collection (第一集)" is not "Collection (第二集)"
    const [searchA, searchB] = searchStrings(otherNumber ? [a, b] : [withoutReading(a), withoutReading(b)]);

    const sensitivity = MARKS_COUNT.test(searchA) ? "accent" : "base";
    const match = searchA.localeCompare(searchB, "en", { sensitivity, ignorePunctuation: false }) === 0;

    // One character apart, and another name: "Movement 1" and "Movement 2", or "!!!" and "!!!!"
    if (!match && (otherNumber || ![searchA, searchB].every(hasWords)))
        return { match, contains: false, similarity: 0 };

    // One letter has no pairs to score, so "7" beside "7" would get 0
    const similarity = match ? 1 : stringSimilarity(searchA, searchB);
    let contains = (twoWayContain) ?
        searchA.indexOf(searchB) > -1 || searchB.indexOf(searchA) > -1
        :
        searchA.indexOf(searchB) > -1;

    // To small titles shouldn't use contain
    if (searchA.length < 5 || searchB.length < 5)
        contains = false;


    return { match, contains, similarity };
}
