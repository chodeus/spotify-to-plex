import axios, { AxiosError, type AxiosResponse } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAppleMusicPlaylist } from './getAppleMusicPlaylist';

const PLAYLIST = 'pl.f4d106fed2bd41149aaacabb233eb5eb';
const ART = 'https://is1-ssl.mzstatic.com/image/thumb';
const FORMAT_CHANGED = `Apple Music's page for playlist ${PLAYLIST} holds no playlist where one is expected: its format may have changed`;

// A playlist's page as music.apple.com serves it, cut to the fields that tell its parts apart; the listener's names are made up
const descriptor = (kind: string, id: string) => ({ kind, identifiers: { storeAdamID: id } });
const link = (title: string, kind: string, id: string) => ({ title, segue: { $kind: 'flowAction', destination: { kind: 'catalogItemDetailPage', contentDescriptor: descriptor(kind, id) } } });
const artwork = (path: string) => ({ dictionary: { bgColor: '19180e', hasP3: false, height: 3000, url: `${ART}/${path}/{w}x{h}bb.{f}`, width: 3000 } });
const row = (id: string, title: string, artists: string[], [album, albumId]: [string, string], duration: number) => ({
    id: `track-lockup - ${PLAYLIST} - ${id}`,
    title,
    trackNumber: null,
    tertiaryLinks: [link(album, 'album', albumId)],
    duration,
    contentDescriptor: descriptor('song', id),
    artwork: artwork(`Music221/v4/${id}.jpg`),
    subtitleLinks: artists.map(artist => link(artist, 'artist', '1446365464')),
    isDisabled: false,
    artistName: artists.join(' & ')
});
const housewife = row('6822497774', 'Housewife', ['Tate McRae'], ['Housewife - Single', '6822497770'], 208_810);
const solarEclipse = row('6818209989', 'Solar Eclipse', ['Drake', 'Don Toliver'], ['HABIBTI (FOMO)', '6818209777'], 218_389);
const animal = row('1891779776', 'Animal', ['KATSEYE'], ['WILD - EP', '1891779764'], 158_494);
const header = {
    id: `playlist-detail-header - ${PLAYLIST}`,
    artwork: artwork('Features/v4/4ca32be7.png'),
    title: 'Today’s Hits',
    subtitleLinks: [link('Apple Music Hits', 'appleCurator', '1526756058')],
    modalPresentationDescriptor: { paragraphText: 'At the top of this week’s playlist is <b>Tate McRae</b>.' },
    trackCount: 3
};
// A listener's own playlist: a name as typed, no picture, a link to the listener's profile
const ownHeader = {
    ...header,
    artwork: null,
    title: 'Dinner Mix ',
    subtitleLinks: [{ title: 'listener', segue: { $kind: 'flowAction', destination: { kind: 'catalogPage', intent: { handle: 'listener', storefront: 'us', language: null, $kind: 'SocialProfilePageIntent' } } } }]
};
const more = { $kind: 'PlaylistPaginationIntent', url: `/v1/catalog/us/playlists/${PLAYLIST}/tracks?l=en-US&offset=300`, id: PLAYLIST, isChart: false };

const sections = (top: unknown, rows: unknown) => [
    { id: `playlist-detail-header-section - ${PLAYLIST}`, itemKind: 'containerDetailHeaderLockup', presentation: { kind: 'single' }, items: [top] },
    { id: `track-list - ${PLAYLIST}`, itemKind: 'trackLockup', presentation: { kind: 'collection', layout: 'list' }, items: rows },
    { id: `track-list-footer-section - ${PLAYLIST}`, itemKind: 'containerDetailTracklistFooterLockup', presentation: { kind: 'single' }, items: [{ id: `track-list-footer - ${PLAYLIST}`, hidden: false, description: '3 songs, 10 minutes' }] }
];
const LD_JSON = '<script id=schema:music-playlist type="application/ld+json">{"@type":"MusicPlaylist","name":"Today’s Hits"}</script>';
const html = (script: string) => ({ data: `<!DOCTYPE html>\n<html dir="ltr" lang="en-US"><head>${LD_JSON}</head><body><script type="application/json" id="serialized-server-data">${script}</script>\n</body></html>` });
// Apple writes a "<" in the data as \u003C
const page = (inner: unknown) => html(JSON.stringify({ data: [{ intent: { $kind: 'PlaylistDetailPageIntent' }, data: inner }], userTokenHash: '' }).replaceAll('<', String.raw`\u003C`));
const playlistPage = (rows: unknown, top: unknown = header, rest = {}) => page({ pageMetrics: {}, sections: sections(top, rows), ...rest });
// The error axios itself throws for an answered request
const answeredWith = (status: number) => new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_REQUEST', undefined, undefined, { status, headers: {}, data: '<!DOCTYPE html>' } as AxiosResponse);

describe('getAppleMusicPlaylist', () => {
    const get = vi.spyOn(axios, 'get');

    beforeEach(() => {
        // A reset spy calls the real axios again: every test that expects no request still gets none
        get.mockReset().mockRejectedValue(new Error('no answer set for this request'));
        vi.spyOn(console, 'log').mockImplementation(() => { /* expected */ });
    });

    afterEach(() => {
        vi.mocked(console.log).mockRestore();
    });

    it("gives the playlist with a track for each row, in the page's order, and names an album without Apple's ending for a single or an EP", async () => {
        get.mockResolvedValue(playlistPage([housewife, solarEclipse, animal]));

        const playlist = await getAppleMusicPlaylist('us', PLAYLIST);

        expect(get.mock.calls).toEqual([[`https://music.apple.com/us/playlist/${PLAYLIST}`, { responseType: 'text', timeout: 30_000 }]]);
        expect(playlist).toEqual({
            type: 'spotify-playlist',
            source: 'applemusic',
            id: PLAYLIST,
            title: 'Today’s Hits',
            owner: 'Apple Music Hits',
            image: `${ART}/Features/v4/4ca32be7.png/500x500bb.jpg`,
            tracks: [
                { id: '6822497774', title: 'Housewife', album: 'Housewife', artists: ['Tate McRae'], album_id: '6822497770', duration_ms: 208_810 },
                { id: '6818209989', title: 'Solar Eclipse', album: 'HABIBTI (FOMO)', artists: ['Drake', 'Don Toliver'], album_id: '6818209777', duration_ms: 218_389 },
                { id: '1891779776', title: 'Animal', album: 'WILD', artists: ['KATSEYE'], album_id: '1891779764', duration_ms: 158_494 }
            ]
        });
        expect(console.log).not.toHaveBeenCalled();
    });

    it("reads a listener's own playlist: its name without the space after it, the first track's cover as its picture, and no duration for a song Apple no longer plays", async () => {
        const { duration: _duration, ...gone } = { ...housewife, isDisabled: true };
        get.mockResolvedValue(playlistPage([gone, animal], { ...ownHeader, trackCount: 2 }));

        const playlist = await getAppleMusicPlaylist('us', PLAYLIST);

        expect(playlist).toMatchObject({ title: 'Dinner Mix', owner: 'listener', image: `${ART}/Music221/v4/6822497774.jpg/500x500bb.jpg` });
        expect(playlist.tracks.map(track => [track.title, track.duration_ms])).toEqual([['Housewife', undefined], ['Animal', 158_494]]);
    });

    it('names the whole artist credit for a row that lists no artists, no album id for a row whose third column is no album, and no duration that is no number', async () => {
        get.mockResolvedValue(playlistPage([{ ...solarEclipse, subtitleLinks: [], tertiaryLinks: [], duration: null }, { ...animal, tertiaryLinks: [link('WILD', 'station', '1891779764')] }], { ...header, trackCount: 2 }));

        const { tracks } = await getAppleMusicPlaylist('us', PLAYLIST);

        expect(tracks.map(track => [track.artists, track.album, track.album_id, track.duration_ms])).toEqual([[['Drake & Don Toliver'], '', 'unknown', undefined], [['KATSEYE'], 'WILD', 'unknown', 158_494]]);
    });

    it('leaves out a row that is no song, has no title or has an id that is not a number, and says how many', async () => {
        const video = { ...housewife, contentDescriptor: descriptor('musicVideo', '6822497999') };
        const uploaded = { ...animal, contentDescriptor: descriptor('song', 'i.PkdZbmWTa3J4eM') };
        get.mockResolvedValue(playlistPage([video, { ...animal, title: ' ' }, { ...animal, title: 5 }, uploaded, null, solarEclipse], { ...header, trackCount: 6 }));

        const { tracks } = await getAppleMusicPlaylist('us', PLAYLIST);

        expect(tracks.map(track => track.title)).toEqual(['Solar Eclipse']);
        expect(vi.mocked(console.log).mock.calls).toEqual([[`Apple Music gave no title or song id for 5 of the 6 tracks of playlist ${PLAYLIST}; left out`]]);
    });

    it('fails when no row of the page is a song with a title', async () => {
        get.mockResolvedValue(playlistPage([{ ...housewife, title: null }, {}]));

        await expect(getAppleMusicPlaylist('us', PLAYLIST)).rejects.toThrow(`Apple Music gave no title or song id for any of the 2 tracks of playlist ${PLAYLIST}`);
    });

    it('gives the listed tracks of a playlist whose page says that more follow, and how many rows the page lists, a left-out one included', async () => {
        get.mockResolvedValue(playlistPage([housewife, { ...solarEclipse, title: null }, animal], header, { nextIntent: more }));

        const playlist = await getAppleMusicPlaylist('us', PLAYLIST);

        expect(playlist.tracks.map(track => track.title)).toEqual(['Housewife', 'Animal']);
        expect(playlist.first_tracks).toBe(3);
        expect(vi.mocked(console.log).mock.calls).toContainEqual([`Apple Music's public page lists only the first 3 tracks of playlist ${PLAYLIST}`]);
    });

    it('says when Apple counts more tracks than its page lists with no more to follow, and gives the listed ones as the whole playlist', async () => {
        get.mockResolvedValue(playlistPage([housewife, animal]));

        const playlist = await getAppleMusicPlaylist('us', PLAYLIST);

        expect(playlist.tracks.map(track => track.title)).toEqual(['Housewife', 'Animal']);
        expect(playlist).not.toHaveProperty('first_tracks');
        expect(vi.mocked(console.log).mock.calls).toEqual([[`Apple Music counts 3 tracks in playlist ${PLAYLIST}, and its page lists 2`]]);
    });

    it('gives an emptied playlist with no tracks, and fails for a page that lists none though Apple counts some or says that more follow', async () => {
        get.mockResolvedValue(playlistPage([], { ...header, trackCount: 0 }));
        await expect(getAppleMusicPlaylist('us', PLAYLIST)).resolves.toMatchObject({ title: 'Today’s Hits', tracks: [] });

        const none = `Apple Music's page for playlist ${PLAYLIST} lists none of its tracks`;
        get.mockResolvedValue(playlistPage([]));
        await expect(getAppleMusicPlaylist('us', PLAYLIST)).rejects.toThrow(none);

        get.mockResolvedValue(playlistPage([], { ...header, trackCount: null }, { nextIntent: more }));
        await expect(getAppleMusicPlaylist('us', PLAYLIST)).rejects.toThrow(none);
    });

    it.each([
        ['is another page', { data: `<!DOCTYPE html>\n<html><head>${LD_JSON}</head><body></body></html>` }],
        ['is empty', { data: '' }],
        ['carries data that is cut short', html('{"data":[{"intent":{')],
        ['carries no data', html('null')],
        ['carries data of another shape', html('{"data":{"sections":[]}}')],
        ['has no sections', page({ pageMetrics: {} })],
        ['has sections that are no list', page({ sections: { 0: sections(header, [housewife])[0] } })],
        ['has no header', page({ sections: sections(header, [housewife]).slice(1) })],
        ['has an empty header', playlistPage([housewife], null)],
        ['has a header without a title', playlistPage([housewife], { ...header, title: ' ' })],
        ['has no track list', page({ sections: sections(header, [housewife]).filter(section => section.itemKind !== 'trackLockup') })],
        ['has a track list that is no list', playlistPage({ 0: housewife })]
    ])('fails on a page that %s', async (_shape, answer) => {
        get.mockResolvedValue(answer);

        await expect(getAppleMusicPlaylist('us', PLAYLIST)).rejects.toThrow(FORMAT_CHANGED);
    });

    it('says a playlist Apple Music does not show may be private or deleted', async () => {
        get.mockRejectedValue(answeredWith(404));

        await expect(getAppleMusicPlaylist('us', PLAYLIST)).rejects.toThrow(`Apple Music shows no public playlist ${PLAYLIST} in its "us" storefront: it may be private or deleted`);
    });

    it('names the status of any other refusal, and the reason of a request with no answer', async () => {
        get.mockRejectedValueOnce(answeredWith(503));
        await expect(getAppleMusicPlaylist('us', PLAYLIST)).rejects.toThrow(`Apple Music could not be read for playlist ${PLAYLIST}: HTTP 503`);

        get.mockRejectedValueOnce(new AxiosError('timeout of 30000ms exceeded', 'ECONNABORTED'));
        await expect(getAppleMusicPlaylist('us', PLAYLIST)).rejects.toThrow(`Apple Music could not be read for playlist ${PLAYLIST}: timeout of 30000ms exceeded`);
    });

    it.each([
        ['US', PLAYLIST], ['usa', PLAYLIST], ['', PLAYLIST], ['us/playlist', PLAYLIST],
        ['us', ''], ['us', '6822497770'], ['us', `${PLAYLIST}/../../album/1`], ['us', `${PLAYLIST}?l=en`]
    ])('asks nothing for a storefront or a playlist id of another shape: %j, %j', async (storefront, id) => {
        await expect(getAppleMusicPlaylist(storefront, id)).rejects.toThrow(`Not an Apple Music playlist: ${storefront}/${id}`);
        expect(get).not.toHaveBeenCalled();
    });
});
