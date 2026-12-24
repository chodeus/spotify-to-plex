/** Marks a search in which a request failed. With a result it still found the track, but an analysis lists every search. */
export function failedMark(errored: boolean, found: readonly unknown[], analyze = false): { failed?: true } {
    return errored && (analyze || found.length === 0) ? { failed: true } : {};
}
