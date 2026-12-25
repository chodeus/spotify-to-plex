import { generateError } from '@/helpers/errors/generateError';
import { getDiscordWebhook, removeDiscordWebhook, saveDiscordWebhook } from '@spotify-to-plex/plex-config/functions/discordWebhook';
import { isDiscordWebhook, knowsWebhook, sendDiscord } from '@spotify-to-plex/shared-utils/notifications/discord';
import { canEncrypt } from '@spotify-to-plex/shared-utils/security/constants';
import type { NextApiRequest, NextApiResponse } from 'next';
import { createRouter } from 'next-connect';

const NOT_DISCORD = 'This is not the address of a Discord webhook. It starts with https://discord.com/api/webhooks/';
const NO_KEY = 'This address is a secret, so the app only saves it encrypted. Give the container a valid ENCRYPTION_KEY first: openssl rand -hex 32 makes one.';

/** Of the saved address. unreadable: saved with another ENCRYPTION_KEY; deleted: Discord does not know it. */
export type GetNotificationsResponse = { state: 'none' | 'saved' | 'unreadable' | 'deleted' };

async function webhookState(): Promise<GetNotificationsResponse['state']> {
    const webhook = await getDiscordWebhook();
    if (webhook === undefined)
        return 'unreadable';

    if (!webhook)
        return 'none';

    return await knowsWebhook(webhook) ? 'saved' : 'deleted';
}

// The address lets anyone post in the channel: no answer holds it, only its state
const router = createRouter<NextApiRequest, NextApiResponse>()
    .get(async (_req, res) => {
        res.json({ state: await webhookState() } satisfies GetNotificationsResponse);
    })
    .put(async (req, res) => {
        const { webhook } = req.body;
        if (!isDiscordWebhook(webhook))
            return res.status(400).json({ error: NOT_DISCORD });

        if (!canEncrypt)
            return res.status(409).json({ error: NO_KEY });

        await saveDiscordWebhook(webhook);
        res.json({ ok: true });
    })
    .delete(async (_req, res) => {
        await removeDiscordWebhook();
        res.json({ ok: true });
    })
    // A test of the address in the request, else of the saved one
    .post(async (req, res) => {
        const webhook = req.body.webhook || await getDiscordWebhook();
        if (!isDiscordWebhook(webhook))
            return res.status(400).json({ error: NOT_DISCORD });

        await sendDiscord(webhook, 'Test from Playlists to Plex', ['Notifications work. You get one when something new does not sync.']);
        res.json({ ok: true });
    });

export default router.handler({
    onError: (err: unknown, req: NextApiRequest, res: NextApiResponse) => {
        generateError(req, res, "Notifications", err);
    }
});
