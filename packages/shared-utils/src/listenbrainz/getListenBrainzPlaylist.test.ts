import axios, { AxiosError, type AxiosResponse } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getListenBrainzPlaylist } from './getListenBrainzPlaylist';

const PLAYLIST = '7f3d1c2a-9b4e-4c1d-8a6f-2e5b9c0d4a71';
const [SECOND, THIRD, FOURTH] = ['0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d', '5d6e7f80-9a1b-4c2d-8e3f-4a5b6c7d8e9f', '9c8b7a65-4d3e-4f2a-9b1c-0d9e8f7a6b5c'];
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
// The release its metadata answered for each of the three recordings; the second is not the release with the cover art
const releases = {
    '863dd3b3-c525-427c-a0fb-faa75b1dde37': { recording: { name: 'Can You Feel My Heart' }, release: { album_artist_name: 'Bring Me the Horizon', caa_id: 6_991_166_746, caa_release_mbid: '1637ac31-0dde-4552-8701-269d5d6730e1', mbid: '1637ac31-0dde-4552-8701-269d5d6730e1', name: 'Sempiternal', release_group_mbid: 'f0c8edf8-26a7-4425-9ce9-82b00e90669a', year: 2013 } },
    '523fb306-8fca-4287-8feb-99a4cd6b02c5': { recording: { name: 'Slip Out the Back' }, release: { album_artist_name: 'Fort Minor', caa_id: 5_679_595_607, caa_release_mbid: '8ab9e724-027c-35f3-a941-29efcf935528', mbid: '4b6ca48c-f7db-439d-ba57-6104b5fec61e', name: 'The Rising Tied', release_group_mbid: '7000572e-05be-3380-9e2e-fbabdc7baf02', year: 2005 } },
    'a6e4c724-cba9-44d5-b72a-43e7629190ed': { recording: { name: 'Cold' }, release: { album_artist_name: 'Sugardaddy Superstar', caa_id: 41_885_522_083, caa_release_mbid: 'd3ae1799-c744-453a-9d39-77928b5a4bc4', mbid: 'd3ae1799-c744-453a-9d39-77928b5a4bc4', name: 'Cold', release_group_mbid: 'aae2fb41-64d0-4628-88f0-8b363cf94756', year: 2002 } }
};
// The page it sends at times in place of an answer, with status 200; cut short
const browserCheck = { data: '<!DOCTYPE html><html><head><meta charset="utf-8">\n<title>Verifying your browser</title>' };

const answer = (track: unknown) => ({ data: { playlist: {
    creator: 'listener', date: '2026-12-05T01:41:27.170429+00:00', identifier: `https://listenbrainz.org/playlist/${PLAYLIST}`, title: 'Road Mix', track
} } });
// The error axios itself throws for an answered request
const answeredWith = (status: number, error: string, headers = {}) => new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_REQUEST', undefined, undefined, { status, headers, data: { code: status, error } } as AxiosResponse);
// What ListenBrainz's rate limit answers once the window's requests are used up, with the headers of that answer
const overLimit = answeredWith(429, 'You have exceeded your rate limit. See the X-RateLimit-* response headers for more information on your current rate limit.', {
    'x-ratelimit-limit': '30', 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1797941760', 'x-ratelimit-reset-in': '7'
});

describe('getListenBrainzPlaylist', () => {
    const get = vi.spyOn(axios, 'get');
    const post = vi.spyOn(axios, 'post');
    let clock = Date.now();

    beforeEach(() => {
        // An hour after the last test: the wait a refusal left behind there is over
        clock += 3_600_000;
        vi.useFakeTimers({ now: clock });
        // A reset spy calls the real axios again: every test that expects no request still gets none
        get.mockReset().mockRejectedValue(new Error('no answer set for this request'));
        // The metadata holds no recording, unless a test sets its answer
        post.mockReset().mockResolvedValue({ data: {} });
        vi.spyOn(console, 'log').mockImplementation(() => { /* expected */ });
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.mocked(console.log).mockRestore();
    });

    it('gives the playlist with a track for each recording, in the playlist order, each under its own release and that release\'s artist', async () => {
        get.mockResolvedValue(answer([twoArtists, oneArtist, noDuration]));
        post.mockResolvedValue({ data: releases });

        const playlist = await getListenBrainzPlaylist(PLAYLIST);

        expect(get).toHaveBeenCalledTimes(1);
        expect(get.mock.calls[0]?.[0]).toBe(`https://api.listenbrainz.org/1/playlist/${PLAYLIST}`);
        expect(post.mock.calls.map(call => call.slice(0, 2))).toEqual([['https://api.listenbrainz.org/1/metadata/recording/', {
            recording_mbids: ['523fb306-8fca-4287-8feb-99a4cd6b02c5', '863dd3b3-c525-427c-a0fb-faa75b1dde37', 'a6e4c724-cba9-44d5-b72a-43e7629190ed'], inc: 'release'
        }]]);
        expect(playlist).toEqual({
            type: 'spotify-playlist',
            source: 'listenbrainz',
            id: PLAYLIST,
            title: 'Road Mix',
            owner: 'listener',
            image: 'https://coverartarchive.org/release/8ab9e724-027c-35f3-a941-29efcf935528/5679595607-500.jpg',
            tracks: [
                { id: '523fb306-8fca-4287-8feb-99a4cd6b02c5', title: 'Slip Out the Back', album: 'The Rising Tied', artists: ['Fort Minor', 'Mr. Hahn'], album_id: '4b6ca48c-f7db-439d-ba57-6104b5fec61e', album_artist: 'Fort Minor', duration_ms: 236_000 },
                { id: '863dd3b3-c525-427c-a0fb-faa75b1dde37', title: 'Can You Feel My Heart', album: 'Sempiternal', artists: ['Bring Me the Horizon'], album_id: '1637ac31-0dde-4552-8701-269d5d6730e1', album_artist: 'Bring Me the Horizon', duration_ms: 227_552 },
                { id: 'a6e4c724-cba9-44d5-b72a-43e7629190ed', title: 'Cold', album: 'Cold', artists: ['Crossfade'], album_id: 'd3ae1799-c744-453a-9d39-77928b5a4bc4', album_artist: 'Sugardaddy Superstar', duration_ms: undefined }
            ]
        });
    });

    it('keeps the cover art\'s release for a recording the metadata leaves out, and an unknown album id where there is no cover art either', async () => {
        get.mockResolvedValue(answer([noCover, twoArtists, noDuration]));
        post.mockResolvedValue({ data: { 'a6e4c724-cba9-44d5-b72a-43e7629190ed': releases['a6e4c724-cba9-44d5-b72a-43e7629190ed'] } });

        const { tracks } = await getListenBrainzPlaylist(PLAYLIST);

        expect(tracks.map(track => [track.album_id, track.album_artist])).toEqual([
            ['unknown', undefined], ['8ab9e724-027c-35f3-a941-29efcf935528', undefined], ['d3ae1799-c744-453a-9d39-77928b5a4bc4', 'Sugardaddy Superstar']
        ]);
    });

    it('asks for each recording once, and for no more than 1000 in a request', async () => {
        const recording = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
        get.mockResolvedValue(answer(Array.from({ length: 1002 }, (_, n) => ({ title: `Track ${n}`, identifier: [`https://musicbrainz.org/recording/${recording(n % 1001)}`] }))));

        const { tracks } = await getListenBrainzPlaylist(PLAYLIST);

        const asked = post.mock.calls.map(([, body]) => (body as { recording_mbids: string[] }).recording_mbids);
        expect(tracks).toHaveLength(1002);
        expect(asked.map(ids => ids.length)).toEqual([1000, 1]);
        expect(new Set(asked.flat()).size).toBe(1001);
    });

    it('fails when the releases cannot be read', async () => {
        get.mockResolvedValue(answer([oneArtist]));
        post.mockRejectedValue(answeredWith(503, 'Service unavailable'));

        await expect(getListenBrainzPlaylist(PLAYLIST)).rejects.toThrow(`ListenBrainz could not be read for the albums of playlist ${PLAYLIST}: HTTP 503`);
    });

    it('takes the picture from the first track that has cover art', async () => {
        get.mockResolvedValue(answer([noCover, twoArtists]));

        const playlist = await getListenBrainzPlaylist(PLAYLIST);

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

    it('gives an emptied playlist with no tracks, and asks for no releases', async () => {
        get.mockResolvedValue(answer([]));

        const { tracks } = await getListenBrainzPlaylist(PLAYLIST);

        expect(tracks).toEqual([]);
        expect(post).not.toHaveBeenCalled();
    });

    it('fails when no track of the playlist has data', async () => {
        get.mockResolvedValue(answer([noData, noData]));

        await expect(getListenBrainzPlaylist(PLAYLIST)).rejects.toThrow(`ListenBrainz gave no title or recording id for any of the 2 tracks of playlist ${PLAYLIST}`);
    });

    it.each([
        ['no body', null],
        ['no playlist', {}],
        ['no track list', { playlist: { title: 'Road Mix', creator: 'listener' } }],
        ['a track list that is no list', { playlist: { title: 'Road Mix', creator: 'listener', track: { 0: oneArtist } } }]
    ])('fails on an answer with %s', async (_shape, data) => {
        get.mockResolvedValue({ data });

        await expect(getListenBrainzPlaylist(PLAYLIST)).rejects.toThrow(`ListenBrainz answered without a track list for playlist ${PLAYLIST}`);
    });

    describe('when a web page comes in place of an answer', () => {
        it('asks again, for the playlist and for the releases, and gives the playlist once both answer', async () => {
            get.mockResolvedValueOnce(browserCheck)
                .mockResolvedValueOnce(browserCheck)
                .mockResolvedValue(answer([twoArtists]));
            post.mockResolvedValueOnce(browserCheck).mockResolvedValue({ data: releases });

            const loading = getListenBrainzPlaylist(PLAYLIST);
            await vi.runAllTimersAsync();
            const { tracks } = await loading;

            expect(tracks.map(track => track.album_id)).toEqual(['4b6ca48c-f7db-439d-ba57-6104b5fec61e']);
            expect([get.mock.calls.length, post.mock.calls.length]).toEqual([3, 2]);
        });

        it('gives up after four in a row, and says why', async () => {
            get.mockResolvedValue(browserCheck);

            const failed = expect(getListenBrainzPlaylist(PLAYLIST)).rejects.toThrow(`ListenBrainz could not be read for playlist ${PLAYLIST}: it sent a web page or other text in place of the data 4 times in a row, as its browser check does; try again later`);
            await vi.runAllTimersAsync();

            await failed;
            expect(get).toHaveBeenCalledTimes(4);
        });
    });

    describe('after a refusal that names a wait', () => {
        const asked = () => get.mock.calls.map(([url]) => url.slice('https://api.listenbrainz.org/1/playlist/'.length));

        it.each([
            ['the seconds its rate limit names', overLimit, 7000],
            ['the seconds a server error names in Retry-After', answeredWith(503, 'Service unavailable', { 'retry-after': '3' }), 3000]
        ])('holds the next request, for another playlist too, for %s', async (_wait, refusal, ms) => {
            get.mockRejectedValueOnce(refusal).mockResolvedValue(answer([oneArtist]));
            await expect(getListenBrainzPlaylist(PLAYLIST)).rejects.toThrow(`ListenBrainz could not be read for playlist ${PLAYLIST}: HTTP ${refusal.response?.status}`);

            const loading = getListenBrainzPlaylist(SECOND);
            await vi.advanceTimersByTimeAsync(ms - 1);
            expect(asked()).toEqual([PLAYLIST]);

            await vi.advanceTimersByTimeAsync(1);
            expect(asked()).toEqual([PLAYLIST, SECOND]);
            await expect(loading).resolves.toMatchObject({ id: SECOND });
        });

        // Two requests are out when a third is refused; their own refusals come while a fourth waits
        it('holds a waiting request until the last of the waits named meanwhile is over', async () => {
            const refuse: ((error: AxiosError) => void)[] = [];
            const out = () => new Promise<never>((_resolve, reject) => { refuse.push(reject) });
            get.mockReturnValueOnce(out())
                .mockReturnValueOnce(out())
                .mockRejectedValueOnce(overLimit)
                .mockResolvedValue(answer([oneArtist]));
            const first = expect(getListenBrainzPlaylist(PLAYLIST)).rejects.toThrow('HTTP 429');
            const second = expect(getListenBrainzPlaylist(SECOND)).rejects.toThrow('HTTP 503');
            await expect(getListenBrainzPlaylist(THIRD)).rejects.toThrow('HTTP 429');
            const waiting = getListenBrainzPlaylist(FOURTH);

            await vi.advanceTimersByTimeAsync(5000);
            refuse[0]?.(overLimit);
            await first;
            await vi.advanceTimersByTimeAsync(1000);
            refuse[1]?.(answeredWith(503, 'Service unavailable', { 'retry-after': '1' }));
            await second;
            await vi.advanceTimersByTimeAsync(5999);
            expect(asked()).toEqual([PLAYLIST, SECOND, THIRD]);

            await vi.advanceTimersByTimeAsync(1);
            expect(asked()).toEqual([PLAYLIST, SECOND, THIRD, FOURTH]);
            await expect(waiting).resolves.toMatchObject({ id: FOURTH });
        });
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
