/** Marks a search in which a request failed. A search that found the track needs no mark; an analysis always gets it. */
export function failedMark(errored: boolean, found: readonly unknown[], analyze = false): { failed?: true } {
    return errored && (analyze || found.length === 0) ? { failed: true } : {};
}
