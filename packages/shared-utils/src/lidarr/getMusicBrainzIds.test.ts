import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxiosError, type AxiosResponse } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { musicBrainzGet } from './utils/musicBrainzGet';
import { getMusicBrainzIdsByTextSearch } from './getMusicBrainzIdsByTextSearch';
import { getMusicBrainzIds, recheckMusicBrainzRelease } from './getMusicBrainzIds';

vi.mock('./utils/musicBrainzGet', () => ({ musicBrainzGet: vi.fn() }));
vi.mock('./getMusicBrainzIdsByTextSearch', () => ({ getMusicBrainzIdsByTextSearch: vi.fn() }));

// In Spotify's real shape: only such an id is asked for by its Spotify URL
const SPOTIFY_ALBUM = '5Z9iiGl2FcIfa3BMiv6OIw';
const RELEASE = '386221ed-e25e-41cc-9e22-b9f7cac1626c';
const getMock = musicBrainzGet as unknown as Mock;
const textSearchMock = getMusicBrainzIdsByTextSearch as unknown as Mock;

// The errors axios itself throws, as the real isTransientError reads them
const answeredWith = (status: number) => new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_RESPONSE', undefined, undefined, { status } as AxiosResponse);
const timedOut = () => new AxiosError('timeout of 10000ms exceeded', 'ECONNABORTED');

// The URL lookup: Spotify's album URL names a release, and the release names its group and artist
function musicBrainzLinks(releaseId: string | null, releaseGroupId = 'rg-url', releaseTitle = 'Cola', groupTitle = 'Cola') {
    getMock.mockImplementation(async (url: string) => {
        if (url.includes('/ws/2/url?')) {
            if (!releaseId)
                throw answeredWith(404);

            return { data: { relations: [{ direction: 'backward', 'target-type': 'release', release: { id: releaseId } }] } };
        }

        return { data: { id: releaseId, title: releaseTitle, 'release-group': { id: releaseGroupId, title: groupTitle }, 'artist-credit': [{ artist: { id: 'ar-1' } }] } };
    });
}

// No Spotify URL on file: only the release lookup answers, under the id it was asked for, or nothing does
function noUrlOnFile(release?: { title: string; groupTitle: string }) {
    getMock.mockImplementation(async (url: string) => {
        if (url.includes('/ws/2/url?') || !release)
            throw answeredWith(404);

        const id = url.split('/release/')[1]?.split('?')[0];

        return { data: { id, title: release.title, 'release-group': { id: 'rg-now', title: release.groupTitle }, 'artist-credit': [{ artist: { id: 'ar-1' } }] } };
    });
}

describe('getMusicBrainzIds', () => {
    let dir: string;
    const links = () => JSON.parse(readFileSync(join(dir, 'album_musicbrainz_links.json'), 'utf8'));
    const cacheHolds = (entry: object) => writeFileSync(join(dir, 'album_musicbrainz_links.json'), JSON.stringify([{ spotify_album_id: SPOTIFY_ALBUM, musicbrainz_release_group_id: 'rg-cached', musicbrainz_artist_id: 'ar-cached', cached_at: 1, ...entry }]));

    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'mb-ids-'));
        process.env.STORAGE_DIR = dir;
        getMock.mockReset();
        textSearchMock.mockReset();
    });

    afterEach(() => { rmSync(dir, { recursive: true, force: true }) });

    it("returns and caches the release Spotify's album URL is linked to", async () => {
        musicBrainzLinks('rel-1');

        expect(await getMusicBrainzIds(SPOTIFY_ALBUM, 'Artist', 'Album')).toEqual({ status: 'found', releaseGroupId: 'rg-url', artistId: 'ar-1', releaseId: 'rel-1', releaseRequired: false });
        expect(links()[0]).toMatchObject({ musicbrainz_release_group_id: 'rg-url', musicbrainz_release_id: 'rel-1', musicbrainz_release_required: false });
    });

    // MusicBrainz files a remix single as a release inside the original single's group
    it('marks a linked release that is another recording than its group as required, and caches that', async () => {
        musicBrainzLinks('rel-remix', 'rg-url', 'Cola (Robin Schulz remix)');

        expect(await getMusicBrainzIds(SPOTIFY_ALBUM, 'Artist', 'Album')).toMatchObject({ releaseId: 'rel-remix', releaseRequired: true });
        expect(links()[0]).toMatchObject({ musicbrainz_release_id: 'rel-remix', musicbrainz_release_required: true });
    });

    // A pseudo-release translates its group's title: any release of the group will do
    it('does not require a linked pseudo-release, whatever its title', async () => {
        getMock.mockImplementation(async (url: string) => {
            if (url.includes('/ws/2/url?'))
                return { data: { relations: [{ direction: 'backward', 'target-type': 'release', release: { id: 'rel-pseudo' } }] } };

            return { data: { id: 'rel-pseudo', title: 'Kōra', status: 'Pseudo-Release', 'release-group': { id: 'rg-url', title: 'コーラ' }, 'artist-credit': [{ artist: { id: 'ar-1' } }] } };
        });

        expect(await getMusicBrainzIds(SPOTIFY_ALBUM, 'Artist', 'Kōra')).toEqual({ status: 'found', releaseGroupId: 'rg-url', artistId: 'ar-1', releaseId: 'rel-pseudo', releaseRequired: false });
    });

    it('caches a release-group name match as having no release', async () => {
        musicBrainzLinks(null);
        textSearchMock.mockResolvedValue({ status: 'found', releaseGroupId: 'rg-text', artistId: 'ar-2', releaseId: undefined });

        const found = await getMusicBrainzIds(SPOTIFY_ALBUM, 'Artist', 'Album');

        expect(found).toMatchObject({ releaseGroupId: 'rg-text' });
        expect(found).not.toHaveProperty('releaseId', expect.anything());
        expect(links()[0]).toMatchObject({ musicbrainz_release_group_id: 'rg-text', musicbrainz_release_id: null });
    });

    it('caches the required release a name search matched', async () => {
        musicBrainzLinks(null);
        const found = { status: 'found', releaseGroupId: 'rg-text', artistId: 'ar-2', releaseId: 'rel-text', releaseRequired: true };
        textSearchMock.mockResolvedValue(found);

        expect(await getMusicBrainzIds(SPOTIFY_ALBUM, 'Artist', 'Album')).toEqual(found);
        expect(links()[0]).toMatchObject({ musicbrainz_release_group_id: 'rg-text', musicbrainz_release_id: 'rel-text', musicbrainz_release_required: true });
        // Served from the cache next time, release included
        getMock.mockReset();
        expect(await getMusicBrainzIds(SPOTIFY_ALBUM)).toEqual(found);
        expect(getMock).not.toHaveBeenCalled();
    });

    it('answers a recent miss from the cache, unless asked to recheck it', async () => {
        writeFileSync(join(dir, 'album_musicbrainz_misses.json'), JSON.stringify([{ spotify_album_id: SPOTIFY_ALBUM, cached_at: Date.now() }]));
        musicBrainzLinks('rel-1');

        expect(await getMusicBrainzIds(SPOTIFY_ALBUM, 'Artist', 'Album')).toEqual({ status: 'not-found' });
        expect(getMock).not.toHaveBeenCalled();

        // Imported since: the recheck finds it and caches the mapping
        expect(await getMusicBrainzIds(SPOTIFY_ALBUM, 'Artist', 'Album', { recheckMiss: true })).toMatchObject({ status: 'found', releaseGroupId: 'rg-url' });
        expect(links()[0]).toMatchObject({ spotify_album_id: SPOTIFY_ALBUM, musicbrainz_release_group_id: 'rg-url' });
    });

    it('serves a cached release without asking MusicBrainz', async () => {
        cacheHolds({ musicbrainz_release_id: 'rel-cached', musicbrainz_release_required: true });

        expect(await getMusicBrainzIds(SPOTIFY_ALBUM)).toEqual({ status: 'found', releaseGroupId: 'rg-cached', artistId: 'ar-cached', releaseId: 'rel-cached', releaseRequired: true });
        expect(getMock).not.toHaveBeenCalled();
    });

    // MusicBrainz moves a remix from the original single's group to one of its own
    it('caches the group that holds a rechecked release now', async () => {
        cacheHolds({ musicbrainz_release_id: 'rel-remix', musicbrainz_release_required: true });
        musicBrainzLinks('rel-remix', 'rg-remix', 'Cola (Robin Schulz remix)', 'Cola (Robin Schulz remix)');

        await recheckMusicBrainzRelease(SPOTIFY_ALBUM);

        expect(await getMusicBrainzIds(SPOTIFY_ALBUM)).toEqual({ status: 'found', releaseGroupId: 'rg-remix', artistId: 'ar-1', releaseId: 'rel-remix', releaseRequired: false });
        expect(links()).toEqual([expect.objectContaining({ musicbrainz_release_group_id: 'rg-remix', musicbrainz_release_required: false })]);
    });

    // Lidarr lists a release under the id MusicBrainz holds now, so that is the one to pin
    it('caches the id MusicBrainz answers a rechecked release with, when it has merged it into another', async () => {
        cacheHolds({ musicbrainz_release_id: 'rel-old', musicbrainz_release_required: true });
        getMock.mockResolvedValue({ data: { id: 'rel-merged-into', title: 'Cola (Robin Schulz remix)', 'release-group': { id: 'rg-url', title: 'Cola' }, 'artist-credit': [{ artist: { id: 'ar-1' } }] } });

        await recheckMusicBrainzRelease(SPOTIFY_ALBUM);

        expect(getMock).toHaveBeenCalledWith(expect.stringContaining('/ws/2/release/rel-old?'));
        expect(links()).toEqual([expect.objectContaining({ musicbrainz_release_id: 'rel-merged-into', musicbrainz_release_required: true })]);
    });

    // Taken as not required, or answered by a cached miss or a name search's original, it would be searched with any release
    it('keeps a rechecked release required when MusicBrainz cannot say which group holds it', async () => {
        cacheHolds({ musicbrainz_release_id: 'rel-remix', musicbrainz_release_required: true });
        writeFileSync(join(dir, 'album_musicbrainz_misses.json'), JSON.stringify([{ spotify_album_id: SPOTIFY_ALBUM, cached_at: Date.now() }]));
        noUrlOnFile();

        await recheckMusicBrainzRelease(SPOTIFY_ALBUM);

        expect(getMock).toHaveBeenCalledWith(expect.stringContaining('/ws/2/release/rel-remix?'));
        expect(await getMusicBrainzIds(SPOTIFY_ALBUM, 'CamelPhat', 'Cola (Robin Schulz Remix)')).toEqual({ status: 'found', releaseGroupId: 'rg-cached', artistId: 'ar-cached', releaseId: 'rel-remix', releaseRequired: true });
        expect(textSearchMock).not.toHaveBeenCalled();
        expect(links()).toEqual([expect.objectContaining({ musicbrainz_release_id: 'rel-remix', musicbrainz_release_required: true })]);
    });

    it('serves a cached "no release" without asking MusicBrainz', async () => {
        cacheHolds({ musicbrainz_release_id: null });

        expect(await getMusicBrainzIds(SPOTIFY_ALBUM)).toEqual({ status: 'found', releaseGroupId: 'rg-cached', artistId: 'ar-cached', releaseId: undefined, releaseRequired: false });
        expect(getMock).not.toHaveBeenCalled();
    });

    describe('an entry cached before releases were kept', () => {
        it('takes the URL lookup in full when one is on file', async () => {
            cacheHolds({});
            musicBrainzLinks('rel-1');

            expect(await getMusicBrainzIds(SPOTIFY_ALBUM)).toMatchObject({ releaseGroupId: 'rg-url', releaseId: 'rel-1' });
            expect(links()).toEqual([expect.objectContaining({ musicbrainz_release_group_id: 'rg-url', musicbrainz_release_id: 'rel-1' })]);
        });

        it('keeps its mapping, now marked as having no release, when no URL is on file', async () => {
            cacheHolds({});
            musicBrainzLinks(null);

            expect(await getMusicBrainzIds(SPOTIFY_ALBUM)).toEqual({ status: 'found', releaseGroupId: 'rg-cached', artistId: 'ar-cached', releaseId: undefined, releaseRequired: false });
            expect(links()[0]).toMatchObject({ musicbrainz_release_group_id: 'rg-cached', musicbrainz_release_id: null });
            expect(textSearchMock).not.toHaveBeenCalled();
        });

        it('answers unavailable and stays unfilled when MusicBrainz does not answer', async () => {
            cacheHolds({});
            getMock.mockRejectedValue(timedOut());

            expect(await getMusicBrainzIds(SPOTIFY_ALBUM)).toEqual({ status: 'unavailable' });
            expect(links()[0]).toMatchObject({ musicbrainz_release_group_id: 'rg-cached' });
            expect(links()[0]).not.toHaveProperty('musicbrainz_release_id');
        });
    });

    describe('a release cached before it was marked required or not', () => {
        it('is marked by one URL lookup, then served from the cache', async () => {
            cacheHolds({ musicbrainz_release_id: 'rel-remix' });
            musicBrainzLinks('rel-remix', 'rg-cached', 'Cola (Robin Schulz remix)');

            expect(await getMusicBrainzIds(SPOTIFY_ALBUM)).toEqual({ status: 'found', releaseGroupId: 'rg-cached', artistId: 'ar-1', releaseId: 'rel-remix', releaseRequired: true });
            expect(links()).toEqual([expect.objectContaining({ musicbrainz_release_id: 'rel-remix', musicbrainz_release_required: true })]);

            getMock.mockClear();
            expect(await getMusicBrainzIds(SPOTIFY_ALBUM)).toMatchObject({ releaseId: 'rel-remix', releaseRequired: true });
            expect(getMock).not.toHaveBeenCalled();
        });

        it('is marked by the release itself when no URL is on file any more', async () => {
            cacheHolds({ musicbrainz_release_id: 'rel-remix' });
            noUrlOnFile({ title: 'Cola (Robin Schulz remix)', groupTitle: 'Cola' });

            expect(await getMusicBrainzIds(SPOTIFY_ALBUM)).toMatchObject({ releaseGroupId: 'rg-now', releaseId: 'rel-remix', releaseRequired: true });
            expect(links()[0]).toMatchObject({ musicbrainz_release_id: 'rel-remix', musicbrainz_release_required: true });
        });

        it('keeps its release, marked not required, when MusicBrainz has neither its URL nor the release', async () => {
            cacheHolds({ musicbrainz_release_id: 'rel-cached' });
            noUrlOnFile();

            expect(await getMusicBrainzIds(SPOTIFY_ALBUM)).toMatchObject({ releaseGroupId: 'rg-cached', releaseId: 'rel-cached', releaseRequired: false });
            expect(links()[0]).toMatchObject({ musicbrainz_release_id: 'rel-cached', musicbrainz_release_required: false });
        });

        // Taken as not required, a remix would be searched with any release allowed
        it('answers unavailable and stays unmarked when MusicBrainz does not answer', async () => {
            cacheHolds({ musicbrainz_release_id: 'rel-cached' });
            getMock.mockRejectedValue(timedOut());

            expect(await getMusicBrainzIds(SPOTIFY_ALBUM)).toEqual({ status: 'unavailable' });
            expect(links()[0]).toMatchObject({ musicbrainz_release_id: 'rel-cached' });
            expect(links()[0]).not.toHaveProperty('musicbrainz_release_required');
        });
    });

    describe('an album id that is a MusicBrainz release id', () => {
        const asked = () => getMock.mock.calls.map(([url]) => url as string);
        const answersWith = (title: string, groupTitle: string) => getMock.mockResolvedValue({ data: { id: RELEASE, title, 'release-group': { id: 'rg-own', title: groupTitle }, 'artist-credit': [{ artist: { id: 'ar-1' } }] } });

        it("asks for that release alone, and caches its album under the id", async () => {
            answersWith('Sempiternal', 'Sempiternal');

            expect(await getMusicBrainzIds(RELEASE, 'Artist', 'Album')).toMatchObject({ status: 'found', releaseGroupId: 'rg-own', artistId: 'ar-1' });
            expect(asked()).toEqual([`https://musicbrainz.org/ws/2/release/${RELEASE}?inc=release-groups+artist-credits&fmt=json`]);
            expect(links()[0]).toMatchObject({ spotify_album_id: RELEASE, musicbrainz_release_group_id: 'rg-own', musicbrainz_artist_id: 'ar-1' });
        });

        it.each([
            ['names no release for an edition of the album itself', 'Sempiternal (Deluxe Edition)', 'Sempiternal', undefined, false],
            // Filed in the original's group, as a remix single is: the album alone would fetch the original
            ['keeps and requires a release that is another recording than its album', 'Unleashed Beyond', 'Unleashed', RELEASE, true]
        ])('%s, on the lookup and from the cache', async (_case, title, groupTitle, releaseId, required) => {
            answersWith(title, groupTitle);

            const looked = await getMusicBrainzIds(RELEASE, 'Artist', 'Album');
            const cached = await getMusicBrainzIds(RELEASE, 'Artist', 'Album');

            expect([looked, cached].map(found => found.status === 'found' && [found.releaseGroupId, found.releaseId, !!found.releaseRequired])).toEqual([['rg-own', releaseId, required], ['rg-own', releaseId, required]]);
            expect(links()[0]).toMatchObject({ musicbrainz_release_id: releaseId ?? null, musicbrainz_release_required: required });
            expect(asked()).toHaveLength(1);
        });

        // Moved to a group of its own, it is that group's album
        it('drops a rechecked release that is no longer another recording than its album', async () => {
            answersWith('Unleashed Beyond', 'Unleashed');
            await getMusicBrainzIds(RELEASE, 'Artist', 'Album');
            answersWith('Unleashed Beyond', 'Unleashed Beyond');

            await recheckMusicBrainzRelease(RELEASE);

            expect(links()).toEqual([expect.objectContaining({ spotify_album_id: RELEASE, musicbrainz_release_id: null, musicbrainz_release_required: false })]);
        });

        it('searches by name when MusicBrainz has no such release', async () => {
            noUrlOnFile();
            textSearchMock.mockResolvedValue({ status: 'found', releaseGroupId: 'rg-text', artistId: 'ar-2' });

            expect(await getMusicBrainzIds(RELEASE, 'Artist', 'Album')).toMatchObject({ status: 'found', releaseGroupId: 'rg-text' });
            expect(asked()).toEqual([expect.stringContaining(`/ws/2/release/${RELEASE}?`)]);
            expect(textSearchMock).toHaveBeenCalledWith('Artist', 'Album');
        });

        it('answers unavailable, with no name search and nothing cached, when MusicBrainz does not answer', async () => {
            getMock.mockRejectedValue(answeredWith(503));

            expect(await getMusicBrainzIds(RELEASE, 'Artist', 'Album')).toEqual({ status: 'unavailable' });
            expect(textSearchMock).not.toHaveBeenCalled();
            expect(existsSync(join(dir, 'album_musicbrainz_links.json'))).toBe(false);
            expect(existsSync(join(dir, 'album_musicbrainz_misses.json'))).toBe(false);
        });

        it('finds a Spotify album MusicBrainz has no link for by the release another source listed it by, and names no release for an edition of the album itself', async () => {
            noUrlOnFile({ title: 'Sempiternal (Deluxe Edition)', groupTitle: 'Sempiternal' });

            expect(await getMusicBrainzIds('7BXKgh6qHpnNCx3Vkxj8jN', 'Artist', 'Album', { otherReleaseId: RELEASE })).toEqual({ status: 'found', releaseGroupId: 'rg-now', artistId: 'ar-1' });
            expect(textSearchMock).not.toHaveBeenCalled();
            expect(links()).toEqual([expect.objectContaining({ spotify_album_id: '7BXKgh6qHpnNCx3Vkxj8jN', musicbrainz_release_group_id: 'rg-now', musicbrainz_release_id: null })]);
        });

        it("leaves the other source's release unasked when MusicBrainz has a link for the Spotify id", async () => {
            musicBrainzLinks('rel-1');

            expect(await getMusicBrainzIds('7BXKgh6qHpnNCx3Vkxj8jN', 'Artist', 'Album', { otherReleaseId: RELEASE })).toMatchObject({ status: 'found', releaseGroupId: 'rg-url', releaseId: 'rel-1' });
            expect(asked().filter(url => url.includes(RELEASE))).toEqual([]);
        });

        it('still asks for the Spotify URL of a Spotify id first', async () => {
            musicBrainzLinks('rel-1');

            await getMusicBrainzIds('7BXKgh6qHpnNCx3Vkxj8jN', 'Artist', 'Album');

            expect(asked()[0]).toContain('/ws/2/url?resource=https://open.spotify.com/album/7BXKgh6qHpnNCx3Vkxj8jN');
        });
    });

    describe('an album id that is an Apple Music album id', () => {
        const APPLE_ALBUM = '1440935467';

        it('asks MusicBrainz nothing by the id, and caches what the name search finds under it', async () => {
            textSearchMock.mockResolvedValue({ status: 'found', releaseGroupId: 'rg-text', artistId: 'ar-2' });

            expect(await getMusicBrainzIds(APPLE_ALBUM, 'Artist', 'Album')).toMatchObject({ status: 'found', releaseGroupId: 'rg-text' });
            expect(getMock).not.toHaveBeenCalled();
            expect(textSearchMock).toHaveBeenCalledWith('Artist', 'Album');
            expect(links()).toEqual([expect.objectContaining({ spotify_album_id: APPLE_ALBUM, musicbrainz_release_group_id: 'rg-text' })]);
        });

        it('caches a miss under the id when the name search finds nothing', async () => {
            textSearchMock.mockResolvedValue({ status: 'not-found' });

            expect(await getMusicBrainzIds(APPLE_ALBUM, 'Artist', 'Album')).toEqual({ status: 'not-found' });
            expect(getMock).not.toHaveBeenCalled();
            expect(JSON.parse(readFileSync(join(dir, 'album_musicbrainz_misses.json'), 'utf8'))).toEqual([expect.objectContaining({ spotify_album_id: APPLE_ALBUM })]);
        });

        it('asks for the release another source listed the album by, with no name search, and caches its album under the id', async () => {
            noUrlOnFile({ title: 'Sempiternal (Deluxe Edition)', groupTitle: 'Sempiternal' });

            expect(await getMusicBrainzIds(APPLE_ALBUM, 'Artist', 'Album', { otherReleaseId: RELEASE })).toEqual({ status: 'found', releaseGroupId: 'rg-now', artistId: 'ar-1' });
            expect(getMock.mock.calls.map(([url]) => url)).toEqual([`https://musicbrainz.org/ws/2/release/${RELEASE}?inc=release-groups+artist-credits&fmt=json`]);
            expect(textSearchMock).not.toHaveBeenCalled();
            expect(links()).toEqual([expect.objectContaining({ spotify_album_id: APPLE_ALBUM, musicbrainz_release_group_id: 'rg-now', musicbrainz_release_id: null })]);
        });
    });
});
