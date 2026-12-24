import type { SavedItem } from '@spotify-to-plex/shared-types/spotify/SavedItem';
import { plexTargetOf } from '@spotify-to-plex/shared-types/spotify/PlexTargets';

/** How often an item is synced when nothing else was chosen. */
export const DEFAULT_SYNC_DAYS = '2';

/** The settings of one or more items; undefined where the items differ. */
export type ItemSettings = { label?: string; sync?: boolean; sync_interval?: string; plex_target?: ReturnType<typeof plexTargetOf> };

function shared<T>(items: SavedItem[], pick: (item: SavedItem) => T): T | undefined {
    const values = new Set(items.map(item => pick(item)));

    return values.size === 1 ? [...values][0] : undefined;
}

export function sharedSettings(items: SavedItem[]): ItemSettings {
    return {
        label: shared(items, item => item.label ?? ''),
        sync: shared(items, item => !!item.sync),
        // Without an interval of its own, a synced item is synced in every nightly run
        sync_interval: shared(items, item => item.sync_interval ?? (item.sync ? '1' : DEFAULT_SYNC_DAYS)),
        plex_target: shared(items, item => plexTargetOf(item))
    };
}

/** What was typed; emptied again where the items differ, they keep their own. */
export function typed(before: string | undefined, text: string) {
    return text === '' && before === undefined ? undefined : text;
}

/** The changed fields only: one sent unchanged would overwrite the items that differ. */
export function changedSettings(before: ItemSettings, after: ItemSettings): ItemSettings {
    // The window hides the other two once sync is off
    const shown = after.sync === false ? { label: after.label, sync: after.sync } : after;

    return Object.fromEntries(Object.entries(shown).filter(([key, value]) => value !== before[key as keyof ItemSettings]));
}

/** What is wrong with a typed number of days; undefined when it can be saved. */
export function intervalProblem(days: string | undefined) {
    return days === undefined || /^\d+$/.test(days) ? undefined : 'Enter a whole number of days, 0 or more';
}
