import axios, { AxiosError, type AxiosResponse } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getListenBrainzPlaylist } from './getListenBrainzPlaylist';

const PLAYLIST = '7f3d1c2a-9b4e-4c1d-8a6f-2e5b9c0d4a71';
const TRACK = 'https://musicbrainz.org/doc/jspf#track';

// Three tracks as api.listenbrainz.org answers them; the listener and the playlist's names are made up
const oneArtist = {
    album: 'Sempiternal', creator: 'Bring Me the Horizon', duration: 227_552, title: 'Can You Feel My Heart',
    extension: { [TRACK]: {
        added_at: '2026-12-05T01:41:27.179657+00:00', added_by: 'listener',
        additional_metadata: { artists: [{ artist_credit_name: 'Bring Me the Horizon', artist_mbid: '074e3847-f67f-49f9-81f1-8c8cea147e8e', join_phrase: '' }], caa_id: 6_991_166_746, caa_release_mbid: '1637ac31-0dde-4552-8701-269d5d6730e1' },
        artist_identifiers: ['https://musicbrainz.org/artist/074e3847-f67f-49f9-81f1-8c8cea147e8e']
    } },
    identifier: ['https://musicbrainz.org/recording/863dd3b3-c525-427c-a0fb-faa75b1dde37']
};
const twoArtists = {
    album: 'The Rising Tied', creator: 'Fort Minor feat. Mr. Hahn', duration: 236_000, title: 'Slip Out the Back',
    extension: { [TRACK]: {
        added_at: '2026-12-05T01:41:27.179657+00:00', added_by: 'listener',
        additional_metadata: { artists: [{ artist_credit_name: 'Fort Minor', artist_mbid: 'e1564e98-978b-4947-8698-f6fd6f8b0181', join_phrase: ' feat. ' }, { artist_credit_name: 'Mr. Hahn', artist_mbid: 'd07bca29-d980-4100-8cad-065a05f2b343', join_phrase: '' }], caa_id: 5_679_595_607, caa_release_mbid: '8ab9e724-027c-35f3-a941-29efcf935528' },
        artist_identifiers: ['https://musicbrainz.org/artist/e1564e98-978b-4947-8698-f6fd6f8b0181', 'https://musicbrainz.org/artist/d07bca29-d980-4100-8cad-065a05f2b343']
    } },
    identifier: ['https://musicbrainz.org/recording/523fb306-8fca-4287-8feb-99a4cd6b02c5']
};
const noDuration = {
    album: 'Cold', creator: 'Crossfade', title: 'Cold',
    extension: { [TRACK]: {
        added_at: '2026-12-05T01:41:27.179657+00:00', added_by: 'listener',
        additional_metadata: { artists: [{ artist_credit_name: 'Crossfade', artist_mbid: '79d60c41-8fe0-448c-9bec-3f43c10f860a', join_phrase: '' }], caa_id: 41_885_522_083, caa_release_mbid: 'd3ae1799-c744-453a-9d39-77928b5a4bc4' },
        artist_identifiers: ['https://musicbrainz.org/artist/79d60c41-8fe0-448c-9bec-3f43c10f860a']
    } },
    identifier: ['https://musicbrainz.org/recording/a6e4c724-cba9-44d5-b72a-43e7629190ed']
};
// ListenBrainz leaves out what it has not got: a recording with no cover art has neither cover field
const noCover = { ...oneArtist, extension: { [TRACK]: { ...oneArtist.extension[TRACK], additional_metadata: { artists: oneArtist.extension[TRACK].additional_metadata.artists } } } };
// A recording it holds no data for comes with its identifier only
const noData = { extension: { [TRACK]: { added_at: '2026-12-05T01:41:27.179657+00:00', added_by: 'listener' } }, identifier: ['https://musicbrainz.org/recording/11111111-2222-4333-8444-555555555555'] };

const answer = (track: unknown) => ({ data: { playlist: {
    creator: 'listener', date: '2026-12-05T01:41:27.170429+00:00', identifier: `https://listenbrainz.org/playlist/${PLAYLIST}`, title: 'Road Mix', track
} } });
// The error axios itself throws for an answered request
const answeredWith = (status: number, error: string) => new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_REQUEST', undefined, undefined, { status, data: { code: status, error } } as AxiosResponse);

describe('getListenBrainzPlaylist', () => {
    const get = vi.spyOn(axios, 'get');

    beforeEach(() => {
        // A reset spy calls the real axios again: every test that expects no request still gets none
        get.mockReset().mockRejectedValue(new Error('no answer set for this request'));
        vi.spyOn(console, 'log').mockImplementation(() => { /* expected */ });
    });

    afterEach(() => { vi.mocked(console.log).mockRestore() });

    it('gives the playlist with a track for each recording, in the playlist order', async () => {
        get.mockResolvedValue(answer([oneArtist, twoArtists, noDuration]));

        const playlist = await getListenBrainzPlaylist(PLAYLIST);

        expect(get).toHaveBeenCalledTimes(1);
        expect(get.mock.calls[0]?.[0]).toBe(`https://api.listenbrainz.org/1/playlist/${PLAYLIST}`);
        expect(playlist).toEqual({
            type: 'spotify-playlist',
            source: 'listenbrainz',
            id: PLAYLIST,
            title: 'Road Mix',
            owner: 'listener',
            image: 'https://coverartarchive.org/release/1637ac31-0dde-4552-8701-269d5d6730e1/6991166746-500.jpg',
            tracks: [
                { id: '863dd3b3-c525-427c-a0fb-faa75b1dde37', title: 'Can You Feel My Heart', album: 'Sempiternal', artists: ['Bring Me the Horizon'], album_id: '1637ac31-0dde-4552-8701-269d5d6730e1', duration_ms: 227_552 },
                { id: '523fb306-8fca-4287-8feb-99a4cd6b02c5', title: 'Slip Out the Back', album: 'The Rising Tied', artists: ['Fort Minor', 'Mr. Hahn'], album_id: '8ab9e724-027c-35f3-a941-29efcf935528', duration_ms: 236_000 },
                { id: 'a6e4c724-cba9-44d5-b72a-43e7629190ed', title: 'Cold', album: 'Cold', artists: ['Crossfade'], album_id: 'd3ae1799-c744-453a-9d39-77928b5a4bc4', duration_ms: undefined }
            ]
        });
    });

    it('gives a track with no cover art an unknown album id, and takes the picture from the first track that has one', async () => {
        get.mockResolvedValue(answer([noCover, twoArtists]));

        const playlist = await getListenBrainzPlaylist(PLAYLIST);

        expect(playlist.tracks.map(track => track.album_id)).toEqual(['unknown', '8ab9e724-027c-35f3-a941-29efcf935528']);
        expect(playlist.image).toBe('https://coverartarchive.org/release/8ab9e724-027c-35f3-a941-29efcf935528/5679595607-500.jpg');
    });

    it('has no picture when no track has cover art, or a track names a release with no cover id', async () => {
        const { caa_id: _coverId, ...releaseOnly } = oneArtist.extension[TRACK].additional_metadata;
        get.mockResolvedValue(answer([noCover, { ...oneArtist, extension: { [TRACK]: { additional_metadata: releaseOnly } } }]));

        const { image } = await getListenBrainzPlaylist(PLAYLIST);

        expect(image).toBe('');
    });

    it('names the whole artist credit when the track lists no artists', async () => {
        const { artists: _artists, ...covers } = twoArtists.extension[TRACK].additional_metadata;
        get.mockResolvedValue(answer([{ ...twoArtists, extension: { [TRACK]: { ...twoArtists.extension[TRACK], additional_metadata: covers } } }]));

        const { tracks } = await getListenBrainzPlaylist(PLAYLIST);

        expect(tracks[0]?.artists).toEqual(['Fort Minor feat. Mr. Hahn']);
    });

    it('leaves out a recording ListenBrainz holds no data for, and says how many', async () => {
        get.mockResolvedValue(answer([noData, oneArtist]));

        const playlist = await getListenBrainzPlaylist(PLAYLIST);

        expect(playlist.tracks.map(track => track.title)).toEqual(['Can You Feel My Heart']);
        expect(console.log).toHaveBeenCalledWith(`ListenBrainz gave no title or recording id for 1 of the 2 tracks of playlist ${PLAYLIST}; left out`);
    });

    it('gives an emptied playlist with no tracks', async () => {
        get.mockResolvedValue(answer([]));

        const { tracks } = await getListenBrainzPlaylist(PLAYLIST);

        expect(tracks).toEqual([]);
    });

    it('fails when no track of the playlist has data, where an empty list would read as an emptied playlist', async () => {
        get.mockResolvedValue(answer([noData, noData]));

        await expect(getListenBrainzPlaylist(PLAYLIST)).rejects.toThrow(`ListenBrainz gave no title or recording id for any of the 2 tracks of playlist ${PLAYLIST}`);
    });

    it.each([
        ['no body', null],
        ['no playlist', {}],
        ['no track list', { playlist: { title: 'Road Mix', creator: 'listener' } }],
        ['a track list that is no list', { playlist: { title: 'Road Mix', creator: 'listener', track: { 0: oneArtist } } }],
        ['a page of text', '<html>Bad gateway</html>']
    ])('fails on an answer with %s', async (_shape, data) => {
        get.mockResolvedValue({ data });

        await expect(getListenBrainzPlaylist(PLAYLIST)).rejects.toThrow(`ListenBrainz answered without a track list for playlist ${PLAYLIST}`);
    });

    it('says a playlist ListenBrainz does not show may be private or deleted', async () => {
        get.mockRejectedValue(answeredWith(404, `Cannot find playlist: ${PLAYLIST}`));

        await expect(getListenBrainzPlaylist(PLAYLIST)).rejects.toThrow(`ListenBrainz has no public playlist ${PLAYLIST}: it may be private or deleted`);
    });

    it('names the status of any other refusal, and the reason of a request with no answer', async () => {
        get.mockRejectedValueOnce(answeredWith(503, 'Service unavailable'));
        await expect(getListenBrainzPlaylist(PLAYLIST)).rejects.toThrow(`ListenBrainz could not be read for playlist ${PLAYLIST}: HTTP 503`);

        get.mockRejectedValueOnce(new AxiosError('timeout of 30000ms exceeded', 'ECONNABORTED'));
        await expect(getListenBrainzPlaylist(PLAYLIST)).rejects.toThrow(`ListenBrainz could not be read for playlist ${PLAYLIST}: timeout of 30000ms exceeded`);
    });

    it('asks nothing for an id that is not a playlist id', async () => {
        await expect(getListenBrainzPlaylist('../user/listener')).rejects.toThrow('Not a ListenBrainz playlist id: ../user/listener');
        expect(get).not.toHaveBeenCalled();
    });
});
