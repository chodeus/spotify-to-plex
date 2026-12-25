const LETTER_OR_NUMBER = /[\p{L}\p{N}]/u;

/** Whether a name has any letter or number: "+" and "!!!" have none. */
export const hasWords = (name: string) => LETTER_OR_NUMBER.test(name);

/** Words of any script, accents dropped off Latin letters only: "Café" reads "cafe", "ライブ" stays apart from "ライフ". */
export function foldedWords(text: string) {
    return text
        .normalize('NFKD')
        .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
        .normalize('NFC')
        .toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
        .trim();
}
