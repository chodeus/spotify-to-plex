import type { FieldType, OperationType, Pill } from "@/types/MatchFilterTypes";

// A Record, so a field added to MATCH_FILTER_FIELDS does not compile until it has a name here
export const FIELDS: Record<FieldType, { name: string; about: string }> = {
    artist: { name: 'Artist', about: 'Artist name' },
    title: { name: 'Title', about: 'Song title. "Matches" ignores a guest that only one title names' },
    album: { name: 'Album', about: 'Album name' },
    artistWithTitle: { name: 'Artist with title', about: 'The found title, compared with artist and title' },
    artistInTitle: { name: 'Artist in title', about: 'The found title, compared with the artist' },
    version: { name: 'Version', about: 'The version that the titles name (remix, edit, acoustic)' },
    duration: { name: 'Duration', about: 'Song length, similarity only' }
};

type Operation = { value: OperationType; name: string; about: string };

export const TEXT_OPERATIONS: Operation[] = [
    { value: 'match', name: 'Matches', about: 'The same text. Capitals, accents and punctuation do not count.' },
    { value: 'contains', name: 'Contains', about: 'One is part of the other, from 5 characters up' },
    { value: 'similarity', name: 'Similar', about: 'Nearly the same text' }
];

/** The ways to compare a field that say something about it. */
export function operationsOf(field: FieldType): Operation[] {
    if (field === 'version')
        return [{ value: 'match', name: 'Matches', about: 'Both titles name the same version, or none' }];

    return field === 'duration' ? [{ value: 'similarity', name: 'Similar', about: 'Nearly the same length' }] : TEXT_OPERATIONS;
}

export function percent(share: number) {
    return `${Number((share * 100).toFixed(1))}%`;
}

/** A comparison in words: "Title 80% similar". */
export function pillText({ field, operation, threshold = 0 }: Pick<Pill, 'field' | 'operation' | 'threshold'>) {
    const words = { match: 'matches', contains: 'contains', similarity: `${percent(threshold)} similar` };

    return `${FIELDS[field].name}${operation ? ` ${words[operation]}` : ': choose how'}`;
}
