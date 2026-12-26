import axios, { AxiosError, type AxiosResponse } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';

// The web app has no test runner, so its real /api/spotify/token handler runs here; only Spotify's own answer is made up
vi.mock('@/helpers/errors/generateError', async () => import('../../../web/src/helpers/errors/generateError'));
vi.mock('@/helpers/spotifySignInError', async () => import('../../../web/src/helpers/spotifySignInError'));

const refusal = (data: unknown, status = 400) => new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_REQUEST', undefined, undefined, { data, status } as AxiosResponse);

async function signIn(query: Record<string, string>) {
    const { default: handler } = await import('../../../web/pages/api/spotify/token');
    const res = { status: vi.fn().mockReturnThis(), send: vi.fn().mockReturnThis(), setHeader: vi.fn(), redirect: vi.fn() };
    await handler({ method: 'GET', url: '/api/spotify/token', headers: {}, query } as never, res as never);
    const page = String(res.send.mock.calls[0]?.[0]);
    const [, text] = /<\/h1>\s*<p>([^<]*)<\/p>/.exec(page) ?? [];

    return { status: res.status.mock.calls[0]?.[0], text, page };
}

describe('GET /api/spotify/token, when the sign-in fails', () => {
    afterEach(() => { vi.restoreAllMocks() });

    it.each([
        ['an old code', { error: 'invalid_grant', error_description: 'Authorization code expired' }, 'The sign-in code has expired. Go back and connect again.'],
        ['a used code', { error: 'invalid_grant', error_description: 'Invalid authorization code' }, 'The sign-in code is not valid, or it was used before. Go back and connect again.'],
        ['another redirect address', { error: 'invalid_grant', error_description: 'Invalid redirect URI' }, expect.stringContaining('make the redirect URI exactly the same as SPOTIFY_API_REDIRECT_URI')],
        ['a wrong secret', { error: 'invalid_client', error_description: 'Invalid client secret' }, expect.stringContaining('Check SPOTIFY_API_CLIENT_ID and SPOTIFY_API_CLIENT_SECRET')],
        ['an answer that is not JSON', '<html>Bad gateway</html>', 'The app could not finish the sign-in. The technical details say why.']
    ])('says what to do about %s', async (_case, answer, expected) => {
        vi.spyOn(console, 'error').mockImplementation(() => { /* quiet */ });
        vi.spyOn(axios, 'post').mockRejectedValue(refusal(answer));

        const { status, text, page } = await signIn({ code: 'code' });

        expect(status).toBe(400);
        expect(text).toEqual(expected);
        expect(page).toContain('status: 400');
        expect(page).toContain('<a class="back" href="/sources">Back to Sources</a>');
    });

    it('tells Spotify out of reach from an error in the app, and links the guide for a wrong encryption key', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => { /* quiet */ });
        const post = vi.spyOn(axios, 'post').mockRejectedValueOnce(new AxiosError('getaddrinfo ENOTFOUND accounts.spotify.com', 'ENOTFOUND'));
        expect(await signIn({ code: 'code' })).toMatchObject({ status: 400, text: expect.stringContaining('could not reach Spotify') });

        post.mockRejectedValueOnce(new Error('Invalid key length'));
        const { status, text, page } = await signIn({ code: 'code' });
        expect(status).toBe(500);
        expect(text).toContain('ENCRYPTION_KEY must have 64 characters');
        expect(page).toContain('href="https://github.com/chodeus/playlists-to-plex/blob/main/docs/spotify/users.md#encryption"');
    });

    it('says that access was refused only when Spotify says so', async () => {
        expect(await signIn({ error: 'access_denied' })).toMatchObject({ status: 400, text: expect.stringContaining('was not allowed to use the Spotify account') });
        expect(await signIn({ error: 'server_error' })).toMatchObject({ status: 400, text: 'Spotify did not finish the sign-in. Go back and connect again.' });
        expect(await signIn({})).toMatchObject({ status: 400, text: 'Spotify sent no sign-in code. Go back and connect again.' });
    });

    it('shows markup from the address as text', async () => {
        const { page } = await signIn({ error: '<script>alert(1)</script>', error_description: '"><img src=x onerror=alert(1)>' });

        expect(page).toContain('error: &lt;script&gt;alert(1)&lt;/script&gt;\nerror_description: &quot;&gt;&lt;img src=x onerror=alert(1)&gt;');
        expect(page).not.toMatch(/<script|<img/);
    });
});
