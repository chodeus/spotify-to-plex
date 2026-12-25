import { getDiscordWebhook, TOLD_FILE } from '@spotify-to-plex/plex-config/functions/discordWebhook';
import { readJSON, writeJSON } from '@spotify-to-plex/plex-config/utils/fileUtils';
import type { SyncLogCollection, SyncType, SyncTypeLogCollection } from '@spotify-to-plex/shared-types/common/sync';
import type { LidarrSyncLog } from '@spotify-to-plex/shared-types/lidarr/LidarrSyncLog';
import type { SlskdSyncLog } from '@spotify-to-plex/shared-types/slskd/SlskdSyncLog';
import type { SavedItem } from '@spotify-to-plex/shared-types/spotify/SavedItem';
import { discordText, sendDiscord } from '@spotify-to-plex/shared-utils/notifications/discord';
import { openProblems, problemLines, type Problem } from '@spotify-to-plex/shared-utils/sync/openProblems';
import { isSyncRunning } from '@spotify-to-plex/shared-utils/utils/syncLock';

const MOST_LINES = 10;

const isOf = (parts: SyncType[], key: string) => parts.some(part => key.startsWith(`${part}:`));

/** A run that is not marked as ended although nothing runs any more was cut short, when memory ran out say. */
function markCutShort(runs: SyncTypeLogCollection | null, parts: SyncType[]) {
    const cutShort = parts.flatMap(type => {
        const run = runs?.[type];

        return run?.status === 'running' ? [[type, { ...run, status: 'error', error: 'The run did not finish.' }]] : [];
    });

    return { ...runs, ...Object.fromEntries(cutShort) } as SyncTypeLogCollection;
}

/** Keeps what was told of a run that failed as a whole: it did not get to its items, so none of them is known to be solved. */
async function remember(parts: SyncType[], problems: Problem[], untold: Problem[] = []) {
    const keys = problems.map(({ key }) => key);
    const complete = parts.filter(part => !keys.includes(`${part}:run`));
    // Read again: the run of another part may have saved its own since
    const told = await readJSON<string[]>(TOLD_FILE) ?? [];
    const known = new Set([...told.filter(key => !isOf(complete, key)), ...keys]);

    for (const { key } of untold)
        known.delete(key);

    await writeJSON(TOLD_FILE, [...known]);
}

async function tell(webhook: string, problems: Problem[]) {
    const lines = problemLines(problems);
    const more = lines.length - MOST_LINES;
    await sendDiscord(webhook, `${lines.length} new sync problem${lines.length === 1 ? '' : 's'}`, [
        ...lines.slice(0, MOST_LINES).map(({ name, reason }) => `• **${discordText(name, 100)}**: ${discordText(reason, 200)}`),
        ...(more > 0 ? [`and ${more} more`] : []),
        '',
        'The Sync page of Playlists to Plex says more.'
    ]);
}

/**
 * Tells Discord about each problem of these parts once, when it starts; one that was solved and comes back is told again.
 * Only the parts that just ran: another one may be running, and has then cleared its last results.
 */
export async function notify(justRan: SyncType[]) {
    const webhook = await getDiscordWebhook();
    if (webhook === undefined)
        throw new Error('the saved Discord address was encrypted with another ENCRYPTION_KEY. Put that key back, or save the address again on the Notifications page.');

    if (!webhook)
        return;

    const [runs, items, savedItems, lidarr, slskd, told] = await Promise.all([
        readJSON<SyncTypeLogCollection>('sync_type_log.json'),
        readJSON<SyncLogCollection>('sync_log.json'),
        readJSON<SavedItem[]>('spotify_saved_items.json'),
        readJSON<Record<string, LidarrSyncLog>>('lidarr_sync_log.json'),
        readJSON<Record<string, SlskdSyncLog>>('slskd_sync_log.json'),
        readJSON<string[]>(TOLD_FILE)
    ]);
    // Someone may have started one of them by hand meanwhile
    const parts = justRan.filter(part => !isSyncRunning(part));
    const problems = openProblems({ runs: markCutShort(runs, parts), items, savedItems: savedItems ?? [], lidarr, slskd }).filter(({ key }) => isOf(parts, key));
    const fresh = problems.filter(({ key }) => !told?.includes(key));
    // Before the message: what is solved is forgotten also when Discord does not get it
    await remember(parts, problems, fresh);
    if (fresh.length === 0)
        return;

    await tell(webhook, fresh);
    await remember(parts, problems);
}

function run() {
    notify(process.argv.slice(2) as SyncType[]).catch((error: unknown) => {
        console.error(`Could not send the notification: ${error instanceof Error ? error.message : String(error)}`);
    });
}

// Only run if this file is executed directly, not when imported
// eslint-disable-next-line unicorn/prefer-module
if (require.main === module) {
    run();
}
