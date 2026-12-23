import axios, { AxiosError, type AxiosResponse } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAppleMusicAlbumArtist } from './getAppleMusicAlbumArtist';

const ALBUM = '1440935467';
// An album as Apple's lookup lists it, cut to the fields that tell albums apart; the names are made up
const album = (id: number, artist: string) => ({ wrapperType: 'collection', collectionType: 'Album', artistId: 271_256, collectionId: id, artistName: artist, collectionName: 'Road Songs', country: 'USA' });
const answer = (...results: unknown[]) => ({ data: { resultCount: results.length, results } });
const request = (storefront: string) => [`https://itunes.apple.com/lookup?id=${ALBUM}&country=${storefront}`, { timeout: 10_000 }];
// The error axios itself throws for an answered request
const answeredWith = (status: number) => new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_REQUEST', undefined, undefined, { status } as AxiosResponse);

describe('getAppleMusicAlbumArtist', () => {
    const get = vi.spyOn(axios, 'get');

    beforeEach(() => {
        // A reset spy calls the real axios again: every test that expects no request still gets none
        get.mockReset().mockRejectedValue(new Error('no answer set for this request'));
        vi.spyOn(console, 'log').mockImplementation(() => { /* expected */ });
    });

    afterEach(() => {
        vi.mocked(console.log).mockRestore();
    });

    it('gives the artist of the album with the asked id, which Apple lists as a number, from the first storefront that has it', async () => {
        get.mockResolvedValueOnce(answer()).mockResolvedValueOnce(answer(album(1, 'Other Artist'), album(Number(ALBUM), ' Album Artist ')));

        expect(await getAppleMusicAlbumArtist(ALBUM, ['us', 'de', 'fr'])).toEqual({ artist: 'Album Artist', answered: true });
        expect(get.mock.calls).toEqual([request('us'), request('de')]);
    });

    it.each([
        ['no album', answer()],
        ['another album alone', answer(album(1, 'Other Artist'))]
    ])('gives no artist, as Apple\'s answer, and says nothing when every storefront answers with %s', async (_case, answered) => {
        get.mockResolvedValue(answered);

        expect(await getAppleMusicAlbumArtist(ALBUM, ['us', 'de'])).toEqual({ answered: true });
        expect(get.mock.calls).toEqual([request('us'), request('de')]);
        expect(console.log).not.toHaveBeenCalled();
    });

    it('says which storefront did not answer and why, and asks the next one', async () => {
        get.mockRejectedValueOnce(answeredWith(400))
            .mockRejectedValueOnce(new AxiosError('timeout of 10000ms exceeded', 'ECONNABORTED'))
            .mockResolvedValueOnce(answer(album(Number(ALBUM), 'Album Artist')));

        expect(await getAppleMusicAlbumArtist(ALBUM, ['zz', 'us', 'de'])).toEqual({ artist: 'Album Artist', answered: true });
        expect(vi.mocked(console.log).mock.calls).toEqual([
            [`Apple did not say whose album ${ALBUM} is in its "zz" storefront: HTTP 400`],
            [`Apple did not say whose album ${ALBUM} is in its "us" storefront: timeout of 10000ms exceeded`]
        ]);
    });

    it.each([
        ['refuses the request', () => Promise.reject(answeredWith(403)), 'HTTP 403'],
        ['answers with no list of results', () => Promise.resolve({ data: '' }), 'its answer has no list of results']
    ])('gives no artist, as no answer from Apple, and says why when one storefront %s and the others have no such album', async (_case, failed, reason) => {
        get.mockResolvedValueOnce(answer()).mockImplementationOnce(failed)
            .mockResolvedValueOnce(answer());

        expect(await getAppleMusicAlbumArtist(ALBUM, ['us', 'de', 'fr'])).toEqual({ answered: false });
        expect(get.mock.calls).toEqual([request('us'), request('de'), request('fr')]);
        expect(vi.mocked(console.log).mock.calls).toEqual([[`Apple did not say whose album ${ALBUM} is in its "de" storefront: ${reason}`]]);
    });
});
