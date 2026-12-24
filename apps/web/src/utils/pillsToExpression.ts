import type { Pill } from '../types/MatchFilterTypes';

/** The rule that these comparisons make. */
export function pillsToExpression(pills: Pill[]) {
    return pills
        .map(({ combinator, field, operation, threshold }, index) => {
            const comparison = [field, operation].filter(Boolean).join(':');

            return `${index > 0 ? `${combinator} ` : ''}${comparison}${threshold === undefined ? '' : `>=${threshold}`}`;
        })
        .join(' ');
}
