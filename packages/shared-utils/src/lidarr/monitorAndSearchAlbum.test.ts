import axios from 'axios';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { monitorAndSearchAlbum, NOT_LOADED_MESSAGE } from './monitorAndSearchAlbum';

vi.mock('axios', () => ({
    default: { get: vi.fn(), put: vi.fn(), post: vi.fn(), isAxiosError: () => false }
}));

const getMock = axios.get as unknown as Mock;
const postMock = axios.post as unknown as Mock;
const putMock = axios.put as unknown as Mock;

function lidarrHas(album: object) {
    getMock.mockResolvedValue({ data: [{ id: 7, foreignAlbumId: 'rg-1', title: 'Album', monitored: true, artistId: 1, ...album }] });
}

const searched = () => postMock.mock.calls.some(([, body]) => body?.name === 'AlbumSearch');
const pinTo = (id: string) => ({ id, pin: true });
const unpinned = (id: string) => ({ id, pin: false });

describe('monitorAndSearchAlbum', () => {
    beforeEach(() => {
        getMock.mockReset();
        postMock.mockReset();
        putMock.mockReset();
        postMock.mockResolvedValue({ data: {} });
    });

    it('does not search an album Lidarr already holds every track of', async () => {
        lidarrHas({ statistics: { trackFileCount: 4, totalTrackCount: 4 } });

        const outcome = await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key');

        expect(searched()).toBe(false);
        expect(outcome).toEqual({ success: true, message: 'Album complete in Lidarr, not searched' });
    });

    it('searches an album with tracks missing', async () => {
        lidarrHas({ statistics: { trackFileCount: 3, totalTrackCount: 4 } });

        await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key');

        expect(searched()).toBe(true);
    });

    // Lidarr's trackCount leaves out an unmonitored album's tracks that have no file
    it('monitors and searches an unmonitored album with tracks missing', async () => {
        lidarrHas({ monitored: false, statistics: { trackFileCount: 3, trackCount: 3, totalTrackCount: 12 } });

        await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key');

        expect(putMock.mock.calls[0]?.[1]).toMatchObject({ monitored: true });
        expect(searched()).toBe(true);
    });

    // 0 of 0 is not "complete" - it is an album Lidarr has no release tracks for yet
    it('searches an album with no tracks', async () => {
        lidarrHas({ statistics: { trackFileCount: 0, totalTrackCount: 0 } });

        await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key');

        expect(searched()).toBe(true);
    });

    it('searches as before when Lidarr sends no statistics', async () => {
        lidarrHas({});

        await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key');

        expect(searched()).toBe(true);
    });

    describe("pinning Spotify's release", () => {
        const releases = [{ id: 1, foreignReleaseId: 'rel-extended', title: 'Album', monitored: true }, { id: 2, foreignReleaseId: 'rel-spotify', title: 'Album', monitored: false }];
        const empty = { anyReleaseOk: true, releases, statistics: { trackFileCount: 0, totalTrackCount: 1 } };
        const order = () => [...putMock.mock.invocationCallOrder.map(n => [n, 'put']), ...postMock.mock.invocationCallOrder.map(n => [n, 'post'])]
            .sort(([a], [b]) => Number(a) - Number(b)).map(([, call]) => call);

        it('selects it on an empty album and turns any-release-ok off, before searching', async () => {
            lidarrHas(empty);

            const outcome = await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key', pinTo('rel-spotify'));

            expect(putMock.mock.calls[0]?.[1]).toMatchObject({
                monitored: true,
                anyReleaseOk: false,
                releases: [{ id: 1, monitored: false }, { id: 2, monitored: true }]
            });
            expect(order()).toEqual(['put', 'post']);
            expect(outcome.message).toBe("Album already monitored, the wanted release selected, search triggered");
        });

        it('monitors and pins an unmonitored empty album in one update', async () => {
            lidarrHas({ ...empty, monitored: false });

            await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key', pinTo('rel-spotify'));

            expect(putMock).toHaveBeenCalledTimes(1);
            expect(putMock.mock.calls[0]?.[1]).toMatchObject({ monitored: true, anyReleaseOk: false });
        });

        // Switching the release would drop Lidarr's links to the files it already has
        it('leaves an album with files on its release', async () => {
            lidarrHas({ ...empty, statistics: { trackFileCount: 1, totalTrackCount: 2 } });

            await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key', pinTo('rel-spotify'));

            expect(putMock).not.toHaveBeenCalled();
            expect(searched()).toBe(true);
        });

        it('neither changes nor searches an album whose releases Lidarr has not loaded', async () => {
            lidarrHas({ anyReleaseOk: true, releases: [] });

            const outcome = await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key', pinTo('rel-spotify'));

            expect(putMock).not.toHaveBeenCalled();
            expect(searched()).toBe(false);
            expect(outcome).toEqual({ success: false, message: NOT_LOADED_MESSAGE, notLoaded: true });
        });

        it.each([
            ['is complete', { ...empty, statistics: { trackFileCount: 1, totalTrackCount: 1 } }, 'Album complete in Lidarr, not searched'],
            ['is pinned already', { ...empty, anyReleaseOk: false, releases: releases.map(release => ({ ...release, monitored: release.id === 2 })) }, 'Album already monitored, search triggered']
        ])('does not mind a refresh of an album that %s', async (_case, album, message) => {
            lidarrHas(album);
            const { data: albums } = await axios.get('album');
            getMock.mockImplementation(async (url: string) => ({ data: url.endsWith('/command') ? [{ id: 1, name: 'RefreshArtist', status: 'started', body: { artistIds: [1] } }] : albums }));

            expect(await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key', pinTo('rel-spotify'))).toEqual({ success: true, message });
        });

        it("says so when Spotify's release is not in Lidarr's list, and still searches", async () => {
            lidarrHas(empty);

            const outcome = await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key', pinTo('rel-elsewhere'));

            expect(putMock).not.toHaveBeenCalled();
            expect(searched()).toBe(true);
            expect(outcome.message).toBe("Album already monitored, Spotify's release is not in Lidarr's list, search triggered");
        });

        it('does not update an album already pinned to it', async () => {
            lidarrHas({ ...empty, anyReleaseOk: false, releases: releases.map(r => ({ ...r, monitored: r.id === 2 })) });

            await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key', pinTo('rel-spotify'));

            expect(putMock).not.toHaveBeenCalled();
            expect(searched()).toBe(true);
        });

        it('turns any-release-ok off when its release is already the selected one', async () => {
            lidarrHas({ ...empty, releases: releases.map(r => ({ ...r, monitored: r.id === 2 })) });

            await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key', pinTo('rel-spotify'));

            expect(putMock.mock.calls[0]?.[1]).toMatchObject({ anyReleaseOk: false });
        });
    });

    // Pinning used to be unconditional, so albums sent before the setting existed are still pinned
    describe('with pinning off', () => {
        const pinnedToSpotify = [{ id: 1, foreignReleaseId: 'rel-extended', title: 'Album', monitored: false }, { id: 2, foreignReleaseId: 'rel-spotify', title: 'Album', monitored: true }];
        const pinnedEmpty = { anyReleaseOk: false, releases: pinnedToSpotify, statistics: { trackFileCount: 0, totalTrackCount: 1 } };

        it("frees an empty album pinned to Spotify's release, leaving its releases as they are", async () => {
            lidarrHas(pinnedEmpty);

            const outcome = await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key', unpinned('rel-spotify'));

            expect(putMock).toHaveBeenCalledTimes(1);
            expect(putMock.mock.calls[0]?.[1]).toMatchObject({ monitored: true, anyReleaseOk: true, releases: pinnedToSpotify });
            expect(searched()).toBe(true);
            expect(outcome.message).toBe("Album already monitored, Spotify's release unpinned, search triggered");
        });

        it('leaves a release picked by hand pinned', async () => {
            lidarrHas({ ...pinnedEmpty, releases: pinnedToSpotify.map(r => ({ ...r, monitored: r.id === 1 })) });

            await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key', unpinned('rel-spotify'));

            expect(putMock).not.toHaveBeenCalled();
        });

        it('leaves an album with files, or with no statistics yet, pinned', async () => {
            lidarrHas({ ...pinnedEmpty, statistics: { trackFileCount: 1, totalTrackCount: 2 } });
            await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key', unpinned('rel-spotify'));

            lidarrHas({ anyReleaseOk: false, releases: pinnedToSpotify });
            await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key', unpinned('rel-spotify'));

            expect(putMock).not.toHaveBeenCalled();
        });

        it('changes nothing on an album that is not pinned', async () => {
            lidarrHas({ ...pinnedEmpty, anyReleaseOk: true });

            await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key', unpinned('rel-spotify'));

            expect(putMock).not.toHaveBeenCalled();
            expect(searched()).toBe(true);
        });
    });

    // MusicBrainz files a remix single as a release inside the original single's group
    describe('a release that is another recording than its album', () => {
        const cola = [{ id: 1, foreignReleaseId: 'rel-original', title: 'Cola', monitored: true }, { id: 2, foreignReleaseId: 'rel-remix', title: 'Cola (Robin Schulz remix)', monitored: false }];
        const remixSelected = cola.map(r => ({ ...r, monitored: r.id === 2 }));
        const emptyCola = { title: 'Cola', anyReleaseOk: true, releases: cola, statistics: { trackFileCount: 0, totalTrackCount: 1 } };
        const required = (id: string) => ({ id, pin: false, required: true });

        it('is pinned with pinning off', async () => {
            lidarrHas(emptyCola);

            const outcome = await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key', required('rel-remix'));

            expect(putMock.mock.calls[0]?.[1]).toMatchObject({ anyReleaseOk: false, releases: [{ id: 1, monitored: false }, { id: 2, monitored: true }] });
            expect(searched()).toBe(true);
            expect(outcome).toEqual({ success: true, message: "Album already monitored, the wanted release selected, search triggered" });
        });

        it('stays pinned with pinning off', async () => {
            lidarrHas({ ...emptyCola, anyReleaseOk: false, releases: remixSelected });

            const outcome = await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key', required('rel-remix'));

            expect(putMock).not.toHaveBeenCalled();
            expect(outcome).toEqual({ success: true, message: 'Album already monitored, search triggered' });
        });

        // The release is selected already, so the pin drops no file links
        it('is pinned on an album with some of its files', async () => {
            lidarrHas({ ...emptyCola, releases: remixSelected, statistics: { trackFileCount: 1, totalTrackCount: 2 } });

            await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key', required('rel-remix'));

            expect(putMock.mock.calls[0]?.[1]).toMatchObject({ anyReleaseOk: false, releases: remixSelected });
            expect(searched()).toBe(true);
        });

        // A search with any release allowed would fetch the original
        it.each([
            ['Lidarr has not loaded the releases', { title: 'Cola', anyReleaseOk: true, releases: cola }, 'rel-remix',
                { message: NOT_LOADED_MESSAGE, notLoaded: true }],
            ["it is not in Lidarr's list", emptyCola, 'rel-elsewhere',
                { message: "The wanted release is a different recording, and Lidarr's metadata does not list it", releaseNotListed: true }],
            ['the album has files of another release', { ...emptyCola, statistics: { trackFileCount: 1, totalTrackCount: 2 } }, 'rel-remix',
                { message: 'Lidarr\'s album "Cola" is set to its release "Cola" and holds one release per album, so this one was not searched', heldRelease: 'Cola' }],
            ['the album is complete with another release', { ...emptyCola, statistics: { trackFileCount: 2, totalTrackCount: 2 } }, 'rel-remix',
                { message: 'Lidarr\'s album "Cola" is set to its release "Cola" and holds one release per album, so this one was not searched', heldRelease: 'Cola' }],
            ['the album is pinned to another release, even by hand', { ...emptyCola, anyReleaseOk: false }, 'rel-remix',
                { message: 'Lidarr\'s album "Cola" is set to its release "Cola" and holds one release per album, so this one was not searched', heldRelease: 'Cola' }]
        ])('is not searched when %s', async (_case, album, releaseId, refusal) => {
            lidarrHas(album);

            const outcome = await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key', required(releaseId));

            expect(putMock).not.toHaveBeenCalled();
            expect(searched()).toBe(false);
            expect(outcome).toEqual({ success: false, ...refusal });
        });

        it('counts as complete when Lidarr holds every track of it', async () => {
            lidarrHas({ ...emptyCola, releases: remixSelected, statistics: { trackFileCount: 2, totalTrackCount: 2 } });

            const outcome = await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key', required('rel-remix'));

            expect(outcome).toEqual({ success: true, message: 'Album complete in Lidarr, not searched' });
        });

        describe('pinned in Lidarr', () => {
            const pinnedRemix = { ...emptyCola, anyReleaseOk: false, releases: remixSelected };
            const held = 'Lidarr\'s album "Cola" is set to its release "Cola (Robin Schulz remix)" and holds one release per album, so this one was not searched';

            it.each([
                ['no release', undefined],
                ['pinning off', { id: 'rel-original', pin: false }],
                ['pinning on', { id: 'rel-original', pin: true }]
            ])('keeps the original out, with %s', async (_case, release) => {
                lidarrHas(pinnedRemix);

                const outcome = await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key', release);

                expect(putMock).not.toHaveBeenCalled();
                expect(searched()).toBe(false);
                expect(outcome).toEqual({ success: false, message: held, heldRelease: 'Cola (Robin Schulz remix)' });
            });

            // Not "complete": the files are the remix's
            it('keeps the original out once the remix is complete', async () => {
                lidarrHas({ ...pinnedRemix, statistics: { trackFileCount: 2, totalTrackCount: 2 } });

                expect(await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key')).toEqual({ success: false, message: held, heldRelease: 'Cola (Robin Schulz remix)' });
            });

            it('keeps another remix out', async () => {
                lidarrHas({ ...pinnedRemix, releases: [...remixSelected, { id: 3, foreignReleaseId: 'rel-dub', title: 'Cola (Dub)', monitored: false }] });

                expect(await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key', required('rel-dub'))).toEqual({ success: false, message: held, heldRelease: 'Cola (Robin Schulz remix)' });
                expect(searched()).toBe(false);
            });
        });

        it('leaves an album pinned to an edition to the pin rules', async () => {
            lidarrHas({ ...emptyCola, anyReleaseOk: false, releases: cola.map(r => ({ ...r, title: r.id === 1 ? 'Cola (Deluxe Edition)' : 'Cola' })) });

            const outcome = await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key');

            expect(searched()).toBe(true);
            expect(outcome.success).toBe(true);
        });
    });

    it('reports an unreachable Lidarr as the error it is', async () => {
        getMock.mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.5:8686'));

        const outcome = await monitorAndSearchAlbum('rg-1', 'http://lidarr:8686', 'key');

        expect(outcome.success).toBe(false);
        expect(outcome.message).toContain('ECONNREFUSED');
        expect(outcome.message).not.toContain('not found');
    });
});
