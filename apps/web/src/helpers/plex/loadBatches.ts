/** The playlist page's load batches, each track asked for once per load: a second answer could differ from the one shown, picked or selected. */
export function loadBatches<T extends { id: string }>(items: T[], size: number) {
    const asked = new Set<string>();
    const batches: { listed: T[], ask: T[] }[] = [];

    for (let start = 0; start < items.length; start += size) {
        const listed = items.slice(start, start + size);
        const ask = listed.filter(item => {
            if (asked.has(item.id))
                return false;

            asked.add(item.id);

            return true;
        });
        batches.push({ listed, ask });
    }

    return batches;
}
