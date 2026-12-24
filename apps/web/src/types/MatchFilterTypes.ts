/* eslint-disable custom/no-export-only-files */
// Types for the expression-based match filter system
import { MATCH_FILTER_FIELDS } from '@spotify-to-plex/shared-utils/validation/matchFilterFields';

// Expression-based filter configuration (just a string)
export type MatchFilterRule = string; // e.g., "artist:match AND title:match"

// Expression parsing types
export type FieldType = typeof MATCH_FILTER_FIELDS[number];
export type OperationType = 'match' | 'contains' | 'similarity';
export type OperationText = OperationType | `similarity>=${number}`;
export type CombinatorType = 'AND' | 'OR';

export type ParsedCondition = {
  field: FieldType;
  operation: OperationType;
  threshold?: number; // For similarity operations
  negated?: boolean; // For 'not' operator
};

/** One comparison of a match filter rule, with the word that joins it to the one before it */
export type Pill = {
    combinator: string
    field: FieldType
    /** Missing while the rule does not say how to compare the field */
    operation?: 'match' | 'contains' | 'similarity'
    /** From 0 to 1, for similarity */
    threshold?: number
};
