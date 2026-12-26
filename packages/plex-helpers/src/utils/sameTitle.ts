/** Whether two Plex titles are one name, whatever their case, spacing and Unicode form. */
export function sameTitle(a: string, b: string) {
    const fold = (title: string) => title.normalize('NFKC').replaceAll(/\s+/g, ' ')
        .trim()
        .toLowerCase();

    return fold(a) === fold(b);
}
