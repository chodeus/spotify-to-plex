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
