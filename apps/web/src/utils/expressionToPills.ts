import { matchFilterFieldPattern } from '@spotify-to-plex/shared-utils/validation/matchFilterFieldPattern';
import type { FieldType, OperationType, Pill } from '../types/MatchFilterTypes';

const COMPARISON = new RegExp(String.raw`^${matchFilterFieldPattern()}(?::(match|contains)|:(similarity)>=(\d*\.?\d+))?$`);

/** The comparisons of a rule; nothing when it says something that they cannot hold. */
export function expressionToPills(expression: string) {
    if (!expression.trim())
        return [];

    // The words between the comparisons stay in the list, at its odd places
    const parts = expression.trim().split(/\s+(AND|OR)\s+/);
    const pills: Pill[] = [];

    for (let i = 0; i < parts.length; i += 2) {
        const [, field, operation, similarity, threshold] = COMPARISON.exec(parts[i] ?? '') ?? [];
        if (!field)
            return;

        pills.push({ combinator: parts[i - 1] ?? 'AND', field: field as FieldType, operation: (operation ?? similarity) as OperationType | undefined, threshold: threshold ? Number(threshold) : undefined });
    }

    return pills;
}
