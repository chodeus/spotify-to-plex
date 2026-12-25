import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

vi.mock('@spotify-to-plex/shared-utils/spotify/getAccessToken', () => ({ getAccessToken: vi.fn() }));
vi.mock('@spotify-to-plex/shared-utils/spotify/getSpotifyData', () => ({ getSpotifyData: vi.fn() }));

const { getAccessToken } = await import('@spotify-to-plex/shared-utils/spotify/getAccessToken');
const { getSpotifyData } = await import('@spotify-to-plex/shared-utils/spotify/getSpotifyData');
const { loadSpotifyData } = await import('./loadSpotifyData');
const { RateLimitExceededError } = await import('@spotify-to-plex/shared-utils/spotify/RateLimitExceededError');

const tokenMock = getAccessToken as unknown as Mock;
const dataMock = getSpotifyData as unknown as Mock;

const TOKEN = { access_token: 'user-token', token_type: 'Bearer', expires_in: 3600, refresh_token: '' };

describe('loadSpotifyData', () => {
    beforeEach(() => {
        process.env.SPOTIFY_API_CLIENT_ID = 'client';
        process.env.SPOTIFY_API_CLIENT_SECRET = 'secret';
        tokenMock.mockReset();
        dataMock.mockReset();
    });

    // The playlist log shows this message, so a generic one hides why the sync was refused
    it("passes the scraper's own error through when there is no user token to fall back from", async () => {
        tokenMock.mockResolvedValue(null);
        dataMock.mockRejectedValue(new Error('Refusing to sync a truncated playlist'));

        await expect(loadSpotifyData('spotify:playlist:p')).rejects.toThrow('Refusing to sync a truncated playlist');
    });

    it('names the account when a playlist added from one is read without it and fails', async () => {
        tokenMock.mockResolvedValue(undefined);
        dataMock.mockRejectedValue(new Error('SpotifyScraper returned 500'));

        await expect(loadSpotifyData('spotify:playlist:p', 'u1')).rejects.toThrow(/^The Spotify account that this was added from could not be used\. .*Sources page\. SpotifyScraper returned 500$/);
    });

    it("retries an album with the app's own credentials when the user token fails, waiting out a rate limit both times", async () => {
        tokenMock.mockResolvedValue(TOKEN);
        dataMock.mockRejectedValueOnce(new Error('403')).mockResolvedValueOnce({ id: 'a', tracks: [] });

        await expect(loadSpotifyData('spotify:album:a')).resolves.toEqual({ id: 'a', tracks: [] });
        expect(dataMock.mock.calls.map(call => call.slice(1))).toEqual([['spotify:album:a', false, true], ['spotify:album:a', false, true]]);
    });

    // Spotify limits the app as a whole, its own credentials too
    it('does not ask again for an album that Spotify limits', async () => {
        tokenMock.mockResolvedValue(TOKEN);
        dataMock.mockRejectedValue(new RateLimitExceededError());

        await expect(loadSpotifyData('spotify:album:a')).rejects.toThrow(RateLimitExceededError);
        expect(dataMock).toHaveBeenCalledTimes(1);
    });

    it('does not blame the account for a rate limit', async () => {
        tokenMock.mockResolvedValue(undefined);
        dataMock.mockRejectedValue(new RateLimitExceededError());

        await expect(loadSpotifyData('spotify:album:a', 'u1')).rejects.toThrow(RateLimitExceededError);
    });

    it('passes on what the user token was told when the retry fails too', async () => {
        tokenMock.mockResolvedValue(TOKEN);
        dataMock.mockRejectedValueOnce(new Error('Spotify has no album at this link.')).mockRejectedValueOnce(new Error('Failed to get access token.'));

        await expect(loadSpotifyData('spotify:album:a')).rejects.toThrow('Spotify has no album at this link.');
    });

    // The albums job stops waiting for each album once it hears of the limit
    it('passes on a rate limit that the retry meets', async () => {
        tokenMock.mockResolvedValue(TOKEN);
        dataMock.mockRejectedValueOnce(new Error('403')).mockRejectedValueOnce(new RateLimitExceededError());

        await expect(loadSpotifyData('spotify:album:a')).rejects.toThrow(RateLimitExceededError);
    });

    // Spotify gives the app's own credentials no playlist's tracks, and the first load has asked the scraper
    it('loads a playlist once, and passes on why it failed', async () => {
        tokenMock.mockResolvedValue(TOKEN);
        dataMock.mockRejectedValue(new Error('SpotifyScraper returned 500'));

        await expect(loadSpotifyData('spotify:playlist:p')).rejects.toThrow('SpotifyScraper returned 500');
        expect(dataMock).toHaveBeenCalledTimes(1);
    });
});
