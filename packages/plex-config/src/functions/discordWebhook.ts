import { seal } from '@spotify-to-plex/shared-utils/security/seal';
import { unseal } from '@spotify-to-plex/shared-utils/security/unseal';
import { deleteJSON, readJSON, writeJSON } from '../utils/fileUtils';

const FILE = 'notifications.json';

/** The keys of the open problems that Discord was told about. */
export const TOLD_FILE = 'notified_problems.json';

/**
 * The Discord webhook to notify: empty when there is none, undefined when it was saved with another ENCRYPTION_KEY.
 * Whoever has it can post in that channel, so it stays on the server.
 */
export async function getDiscordWebhook() {
    const saved = await readJSON<{ sealed: string }>(FILE);

    return saved ? unseal(saved.sealed) as string | undefined : '';
}

/** Only encrypted: without a valid ENCRYPTION_KEY it throws. */
export async function saveDiscordWebhook(webhook: string) {
    await writeJSON(FILE, { sealed: seal(webhook) });
    // It can be another channel: that one was told nothing yet
    await deleteJSON(TOLD_FILE);
}

export async function removeDiscordWebhook() {
    await deleteJSON(FILE);
    await deleteJSON(TOLD_FILE);
}
