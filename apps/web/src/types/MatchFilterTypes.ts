import { MATCH_FILTER_FIELDS } from '@spotify-to-plex/shared-utils/validation/matchFilterFields';

export type FieldType = typeof MATCH_FILTER_FIELDS[number];
export type OperationType = 'match' | 'contains' | 'similarity';

/** One comparison of a match filter rule, with the word that joins it to the one before it */
export type Pill = {
    combinator: string
    field: FieldType
    /** Missing while the rule does not say how to compare the field */
    operation?: OperationType
    /** From 0 to 1, for similarity */
    threshold?: number
};
