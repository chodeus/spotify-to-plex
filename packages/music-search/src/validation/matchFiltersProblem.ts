import { matchFilterFieldPattern } from '@spotify-to-plex/shared-utils/validation/matchFilterFieldPattern';

const rulePattern = (operation: string) => {
    const comparison = `${matchFilterFieldPattern()}${operation}`;

    return new RegExp(String.raw`^${comparison}(\s+(AND|OR)\s+${comparison})*$`);
};
const OPERATION = String.raw`:(match|contains|similarity>=(0?\.\d+|[01](\.0+)?))`;
const COMPLETE = rulePattern(OPERATION);
const UNFINISHED = rulePattern(`(${OPERATION})?`);

function ruleProblem(filter: unknown) {
    const rule = typeof filter === 'string' ? filter.trim() : '';
    if (!rule)
        return 'is empty';

    if (COMPLETE.test(rule))
        return;

    // A comparison without its operation makes the whole rule match nothing
    return UNFINISHED.test(rule) ? 'does not say how to compare everything in it' : 'is not valid';
}

/** Why these match filters cannot be used, in words for the user; nothing when they can. */
export function matchFiltersProblem(filters: unknown) {
    if (!Array.isArray(filters))
        return 'The match filters are not a list of rules';

    // The search throws without a rule, so saving none would stop every sync
    if (filters.length === 0)
        return 'There is no rule, and a sync cannot run without one';

    const problems = filters.map(filter => ruleProblem(filter));
    const first = problems.findIndex(Boolean);

    return first === -1 ? undefined : `Rule ${first + 1} ${problems[first]}`;
}
