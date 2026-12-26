import type { SyncCounts } from '@spotify-to-plex/shared-types/common/sync';
import type { SavedItem } from '@spotify-to-plex/shared-types/spotify/SavedItem';
import { sourceOf, type Source } from '@spotify-to-plex/shared-utils/sources/sourceLinks';

/** What is known of an item's last sync: when it last worked, and why the try after that failed. */
export type LastSync = SyncCounts & { synced_at?: number; error?: string; failed_at?: number };

export type CardStatus = { kind: 'ok' | 'warning' | 'error' | 'off' | 'running'; text: string; detail?: string; songs?: string };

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

/** How often the item is synced: "every 2 days"; undefined when it is not. */
export function syncRhythm({ type, sync, sync_interval: interval = '0' }: SavedItem) {
    if (!sync || type === 'plex-media')
        return;

    // The nightly run syncs an item without a readable interval every time
    const days = Number(interval);

    return days > 1 ? `every ${days} days` : 'every day';
}

/** The groups in use, by name. */
export function groupNames(items: SavedItem[]) {
    return [...new Set(items.flatMap(({ label }) => label ? [label] : []))].sort((a, b) => a.localeCompare(b));
}

/** Where the item comes from and how often it is synced: "Spotify · every 2 days". */
export function cardOrigin(item: SavedItem) {
    const name = `${SOURCE_NAMES[cardSource(item)]}${item.type === 'spotify-album' ? ' album' : ''}`;
    const rhythm = syncRhythm(item);

    return rhythm ? `${name} · ${rhythm}` : name;
}

/** "today, 03:02", "yesterday, 23:59" or "21 Dec, 03:02", with the year when it is another one. */
export function when(time: number, now: Date) {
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

/** "8 playlists and 3 albums" */
function addedText(items: SavedItem[]) {
    const albums = items.filter(item => item.type === 'spotify-album').length;
    const counts = [[items.length - albums, 'playlist'], [albums, 'album']] as const;

    return counts.flatMap(([count, kind]) => count === 0 ? [] : [`${count} ${kind}${count === 1 ? '' : 's'}`]).join(' and ');
}

/** The line under a source's name: what was added from it, and how the last syncs of that went. Without the last syncs, only what was added. */
export function sourceStatus(items: SavedItem[], lastSyncs: Record<string, LastSync> | undefined, now: Date): CardStatus {
    if (items.length === 0)
        return { kind: 'off', text: 'Nothing added yet' };

    const added = addedText(items);
    if (!lastSyncs)
        return { kind: 'off', text: added };

    const syncs = items.map(item => ({ last: lastSyncs[item.id], kind: cardStatus(item, lastSyncs[item.id], now).kind }));
    const failed = syncs.filter(({ kind }) => kind === 'error').length;
    const cut = syncs.filter(({ kind }) => kind === 'warning');
    const problems = failed === 0 ? [] : [`${failed} did not sync`];
    if (cut.length > 0)
        problems.push(cut.length === 1 ? `1 with its first ${cut[0]?.last?.first_tracks} tracks` : `${cut.length} with only their first tracks`);

    if (problems.length > 0)
        return { kind: failed === 0 ? 'warning' : 'error', text: [added, ...problems].join(', ') };

    const newest = Math.max(...syncs.map(({ kind, last }) => kind === 'ok' && last?.synced_at || 0));
    if (newest > 0)
        return { kind: 'ok', text: `${added}, last synced ${when(newest, now)}` };

    return { kind: 'off', text: `${added}, ${items.some(item => item.sync) ? 'not synced yet' : 'automatic sync is off'}` };
}

/** "277 of 293 songs found (94%)"; undefined when that sync counted none. */
export function songsFound({ songs, found }: SyncCounts) {
    if (!songs || found === undefined)
        return;

    if (found >= songs)
        return songs === 1 ? 'Its one song was found' : `All ${songs} songs found`;

    // Rounded down, so 100% is only said of all
    return `${found} of ${songs} songs found (${Math.floor(found / songs * 100)}%)`;
}

/** How the item's last sync went. */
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

    const songs = songsFound(last ?? {});
    if (last?.first_tracks)
        return { kind: 'warning', text: `First ${last.first_tracks} tracks synced`, detail: `${synced}. Apple Music's free public page does not list the rest.`, songs };

    return { kind: 'ok', text: synced, songs };
}
