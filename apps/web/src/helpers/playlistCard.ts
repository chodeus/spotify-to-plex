import type { SavedItem } from '@spotify-to-plex/shared-types/spotify/SavedItem';
import { sourceOf, type Source } from '@spotify-to-plex/shared-utils/sources/sourceLinks';

/** What is known of an item's last sync: when it last worked, and why the try after that failed. */
export type LastSync = { synced_at?: number; first_tracks?: number; error?: string };

export type CardStatus = { kind: 'ok' | 'warning' | 'error' | 'off'; text: string; detail?: string };

export const SOURCE_NAMES: Record<Source | 'plex', string> = { spotify: 'Spotify', listenbrainz: 'ListenBrainz', applemusic: 'Apple Music', plex: 'Plex' };

export function cardSource(item: SavedItem) {
    return item.type === 'plex-media' ? 'plex' : sourceOf(item.uri) ?? 'spotify';
}

/** Each source with items, with how many, in the order of SOURCE_NAMES. */
export function sourceCounts(items: SavedItem[]) {
    const sources = items.map(item => cardSource(item));

    return (Object.keys(SOURCE_NAMES) as (keyof typeof SOURCE_NAMES)[]).flatMap(source => {
        const count = sources.filter(other => other === source).length;

        return count === 0 ? [] : [{ source, count }];
    });
}

const NO_GROUP = 'Uncategorized';

/** The items under their group's name: those without a group first, then the groups by name. */
export function groupByLabel(items: SavedItem[]) {
    const groups = new Map<string, SavedItem[]>();

    for (const item of items) {
        const label = item.label || NO_GROUP;
        groups.set(label, [...groups.get(label) ?? [], item]);
    }

    return [...groups]
        .sort(([a], [b]) => a === NO_GROUP ? -1 : b === NO_GROUP ? 1 : a.localeCompare(b));
}

/** Where the item comes from and how often it is synced: "Spotify · every 2 days". */
export function cardOrigin(item: SavedItem) {
    const name = `${SOURCE_NAMES[cardSource(item)]}${item.type === 'spotify-album' ? ' album' : ''}`;
    if (!item.sync || item.type === 'plex-media')
        return name;

    // The nightly run syncs an item without a readable interval every time
    const days = Number(item.sync_interval ?? 0);

    return `${name} · ${days > 1 ? `every ${days} days` : 'every day'}`;
}

function when(time: number, now: Date) {
    const date = new Date(time);
    const clock = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    if (date.toDateString() === now.toDateString())
        return `today, ${clock}`;

    if (date.toDateString() === yesterday.toDateString())
        return `yesterday, ${clock}`;

    const year = date.getFullYear() === now.getFullYear() ? undefined : 'numeric';

    return `${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year })}, ${clock}`;
}

/** The card's last line: how the item's last sync went. */
export function cardStatus(item: SavedItem, last: LastSync | undefined, now: Date): CardStatus {
    if (item.type === 'plex-media')
        return { kind: 'off', text: 'For Home Assistant' };

    if (!item.sync)
        return { kind: 'off', text: 'Automatic sync is off' };

    const synced = last?.synced_at ? `Synced ${when(last.synced_at, now)}` : undefined;
    if (last?.error)
        return { kind: 'error', text: 'Last sync failed', detail: `${last.error}${synced ? ` (${synced})` : ''}` };

    if (!synced)
        return { kind: 'off', text: 'Not synced yet' };

    if (last?.first_tracks)
        return { kind: 'warning', text: `First ${last.first_tracks} tracks synced`, detail: `${synced}. Apple Music's free public page does not list the rest.` };

    return { kind: 'ok', text: synced };
}
