// "Song - Live" is "Song (Live)": without this the dash would leave both its spaces
const DASH = /\s[–—-]\s/g;
const NOT_LATIN = /[^\d \p{Script=Latin}]/gu;
// Spaces too: tags write "피 땀 눈물" and "피땀눈물"
const NOT_LETTERS = /[^\p{L}\p{M}\p{N}]/gu;

/** A name as it is compared: in lower case, without accents and punctuation; its Latin part, or with anyScript all its letters. */
export function createSearchString(input: string, anyScript: boolean = false) {
    return input
        .normalize('NFD')
        // Latin only: "が" without its mark is another letter
        .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
        .normalize('NFC')
        .toLowerCase()
        .replace(DASH, ' ')
        .replace(/æ/g, 'ae')
        .replace(/œ/g, 'oe')
        .replace(anyScript ? NOT_LETTERS : NOT_LATIN, '')
        .trim();
}
