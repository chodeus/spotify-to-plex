const PARTS = { textProcessing: 'text processing', searchApproaches: 'search approaches', matchFilters: 'match filters' };

/** The matching settings that an exported file's text holds, as a sentence without its stop; nothing when there are none. */
export function importedParts(text: string) {
    let file: unknown;
    try {
        file = JSON.parse(text);
    } catch {
        return;
    }

    if (!file || typeof file !== 'object')
        return;

    const found = Object.entries(PARTS).flatMap(([key, name]) => (file as Record<string, unknown>)[key] ? name : []);
    const sentence = found.join(', ').replace(/, ([^,]+)$/, ' and $1');

    return sentence && sentence.charAt(0).toUpperCase() + sentence.slice(1);
}
