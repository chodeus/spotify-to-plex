import { encrypt } from '@spotify-to-plex/shared-utils/security/encrypt';
import { describeHttpError } from '@spotify-to-plex/http-client/describeHttpError';
import { generateError } from '@/helpers/errors/generateError';
import { noCodeProblem, signInErrorPage, signInProblem } from '@/helpers/spotifySignInError';
import { getStorageDir } from "@spotify-to-plex/shared-utils/utils/getStorageDir";
import { SpotifyCredentials } from '@spotify-to-plex/shared-types/spotify/SpotifyCredentials';
import { SpotifyApi } from '@spotify/web-api-ts-sdk';
import axios from 'axios';
import type { NextApiRequest, NextApiResponse } from 'next';
import { createRouter } from 'next-connect';
import { existsSync, readFileSync } from 'node:fs';
import { writeJsonFileAtomic } from '@spotify-to-plex/shared-utils/utils/writeJsonFileAtomic';
import { join } from 'node:path';

const first = (value?: string | string[]) => Array.isArray(value) ? value[0] : value;

const router = createRouter<NextApiRequest, NextApiResponse>()
    .get(
        async (req, res) => {

            const code = first(req.query.code);
            const refused = first(req.query.error);
            if (refused || !code) {
                res.setHeader('Content-Type', 'text/html');

                return res.status(400).send(signInErrorPage(noCodeProblem(refused, first(req.query.error_description))));
            }

            // Get redirect_uri from query (public redirect flow) or fall back to env var (direct/legacy)
            const redirectUri = (req.query.redirect_uri as string) || `${process.env.SPOTIFY_API_REDIRECT_URI}`;
            const clientId = `${process.env.SPOTIFY_API_CLIENT_ID}`;
            const clientSecret = `${process.env.SPOTIFY_API_CLIENT_SECRET}`;

            if (!redirectUri)
                throw new Error(`Missing environment variables: SPOTIFY_API_REDIRECT_URI`)

            if (!clientId)
                throw new Error(`Missing environment variables: SPOTIFY_API_CLIENT_ID`)

            if (!clientSecret)
                throw new Error(`Missing environment variables: SPOTIFY_API_CLIENT_SECRET`)


            const tokenUrl = 'https://accounts.spotify.com/api/token';

            try {
                const response = await axios.post(
                    tokenUrl,
                    new URLSearchParams({
                        grant_type: 'authorization_code',
                        code,
                        redirect_uri: redirectUri,
                        client_id: clientId,
                        client_secret: clientSecret,
                    }),
                    {
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded',
                        },
                    }
                );

                const { access_token, refresh_token, expires_in, token_type } = response.data;

                const api = SpotifyApi.withAccessToken(clientId, {
                    access_token,
                    expires_in,
                    refresh_token,
                    token_type
                })
                const user = await api.currentUser.profile()
                const credentialsPath = join(getStorageDir(), 'spotify.json')
                const existingCredentials: SpotifyCredentials[] = existsSync(credentialsPath) ? JSON.parse(readFileSync(credentialsPath, 'utf8')) : []
                const previous = existingCredentials.find(item => item.user.id === user.id)
                const spotifyCredentials: SpotifyCredentials = {
                    // A reconnect renews the tokens; the user's sync, label and recent-context settings stay
                    user: {
                        ...previous?.user,
                        id: user.id,
                        name: user.display_name ?? previous?.user.name ?? user.id
                    },
                    access_token: {
                        access_token: encrypt(access_token),
                        refresh_token: encrypt(refresh_token),
                        expires_in,
                        token_type
                    },
                    expires_at: Date.now() + (expires_in * 1000)
                }

                writeJsonFileAtomic(credentialsPath, [...existingCredentials.filter(item => item.user.id !== user.id), spotifyCredentials])

                res.redirect('/sources');
            } catch (error) {
                console.error(`Error exchanging code for token: ${describeHttpError(error)}`);
                res.setHeader('Content-Type', 'text/html');
                res.status(axios.isAxiosError(error) ? 400 : 500).send(signInErrorPage(signInProblem(error)));
            }
        }
    )

export default router.handler({
    onError: (err: unknown, req: NextApiRequest, res: NextApiResponse) => {
        generateError(req, res, "Spotify import", err);
    },
});


