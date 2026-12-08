import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

// plex-music-search has no test runner; the worker's vitest aliases reach its source
vi.mock('@spotify-to-plex/http-client/AxiosRequest', () => ({ AxiosRequest: { get: vi.fn() } }));

const { AxiosRequest } = await import('@spotify-to-plex/http-client/AxiosRequest');
const { getMetadata } = await import('@spotify-to-plex/plex-music-search/actions/getMetadata');

const getMock = AxiosRequest.get as unknown as Mock;
const tooMany = (headers: Record<string, string>) => Object.assign(new Error('Request failed with status code 429'), { response: { status: 429, headers } });
const metadata = [{ ratingKey: '1', title: 'Song' }];
const answer = { data: { MediaContainer: { size: 1, Metadata: metadata } } };

describe('getMetadata', () => {
    beforeEach(() => {
        getMock.mockReset();
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('waits out the pause Plex asks for before its one retry', async () => {
        getMock.mockRejectedValueOnce(tooMany({ 'retry-after': '3' })).mockResolvedValueOnce(answer);

        const lookup = getMetadata('http://plex.test:32400', 'token', '/library/metadata/1');
        await vi.advanceTimersByTimeAsync(2999);
        expect(getMock).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(1);
        await expect(lookup).resolves.toEqual(metadata);
        expect(getMock).toHaveBeenCalledTimes(2);
    });

    it('retries after a second when Plex names no pause', async () => {
        getMock.mockRejectedValueOnce(tooMany({})).mockResolvedValueOnce(answer);

        const lookup = getMetadata('http://plex.test:32400', 'token', '/library/metadata/1');
        await vi.advanceTimersByTimeAsync(999);
        expect(getMock).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(1);
        await expect(lookup).resolves.toEqual(metadata);
        expect(getMock).toHaveBeenCalledTimes(2);
    });
});
