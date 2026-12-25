import { generateError } from '@/helpers/errors/generateError';
import { getSettings } from '@spotify-to-plex/plex-config/functions/getSettings';
import { updateSettings } from '@spotify-to-plex/plex-config/functions/updateSettings';
import { getPlexServers } from '@spotify-to-plex/plex-helpers/utils/getPlexServers';
import { GetPlexPinResponse } from '@spotify-to-plex/shared-types/plex/GetPlexPinResponse';
import { plexTvClient } from '@spotify-to-plex/http-client/plexTvClient';
import { describeHttpError } from '@spotify-to-plex/http-client/describeHttpError';
import type { NextApiRequest, NextApiResponse } from 'next';
import { createRouter } from 'next-connect';

/** The saved server's token for this sign-in; nothing without a saved server, or when plex.tv does not list it. */
async function serverTokenFor(accountToken: string, serverId?: string) {
    if (!serverId)
        return {};

    try {
        const servers = await getPlexServers(accountToken);
        const serverToken = servers.find(({ id }) => id === serverId)?.accessToken;

        return serverToken ? { serverToken } : {};
    } catch (error) {
        console.error(`Signed in, but plex.tv did not list the servers, so the token of the saved one stays: ${describeHttpError(error)}`);

        return {};
    }
}

const router = createRouter<NextApiRequest, NextApiResponse>()
    .post(
        async (_req, res, _next) => {
            try {
                const settings = await getSettings();
                
                if (!settings.pin_id || !settings.pin_code)
                    return res.status(400).json({ error: 'No authentication pin found' });

                const result = await plexTvClient.get<GetPlexPinResponse>(`https://plex.tv/api/v2/pins/${settings.pin_id}`, {
                    params: {
                        code: settings.pin_code,
                        "X-Plex-Client-Identifier": process.env.PLEX_APP_ID,
                    }
                })

                // Null until the pin is approved on plex.tv; saving that would sign the app out
                if (!result.data.authToken)
                    return res.status(409).json({ error: 'Plex has not confirmed the sign-in yet' });

                // The server's token is used before the account's: the one of an older sign-in may be revoked
                const { authToken } = result.data;
                await updateSettings({ token: authToken, ...await serverTokenFor(authToken, settings.id) })
                res.json({ ok: true })

            } catch (error) {
                console.error(`Error verifying Plex authentication: ${describeHttpError(error)}`);
                res.status(500).json({ error: 'Failed to verify authentication' });
            }
        })

export default router.handler({
    onError: (err: unknown, req: NextApiRequest, res: NextApiResponse) => {
        generateError(req, res, "Plex Authentication", err);
    },
});


