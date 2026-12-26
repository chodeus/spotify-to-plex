import { tidalGet } from "./tidalGet";

// The most ids that one later request for them may hold
const MAX_IDS = 20;

/** The ids of the songs or albums that Tidal finds for these words, its best one first. */
export async function searchIds(words: string, kind: 'albums' | 'tracks') {
    // Tidal takes 1 to 256 characters
    const query = [...words.trim()].slice(0, 256).join('');
    if (!query)
        return [];

    const { data = [] } = await tidalGet('/searchResults', { 'filter[query]': query, include: kind });
    const found = data[0]?.relationships?.[kind]?.data ?? [];

    return found.map(({ id }) => id).slice(0, MAX_IDS);
}
