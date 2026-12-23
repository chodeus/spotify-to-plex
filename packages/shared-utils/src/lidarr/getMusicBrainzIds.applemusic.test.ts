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

const APPLE_ALBUM = '1440935467';
const RELEASE = '386221ed-e25e-41cc-9e22-b9f7cac1626c';
const US_REQUEST = 'https://musicbrainz.org/ws/2/url?resource=https://music.apple.com/us/album/1440935467&resource=https://itunes.apple.com/us/album/id1440935467&fmt=json&inc=release-rels';
const US_DE_REQUEST = 'https://musicbrainz.org/ws/2/url?resource=https://music.apple.com/us/album/1440935467&resource=https://music.apple.com/de/album/1440935467&resource=https://itunes.apple.com/us/album/id1440935467&resource=https://itunes.apple.com/de/album/id1440935467&fmt=json&inc=release-rels';
const DE_PLAYLIST = 'applemusic:playlist:de:pl.u-AbCd3fGh1Jk';
const EDITION = { title: 'Sempiternal (Deluxe Edition)', groupTitle: 'Sempiternal' };
const getMock = musicBrainzGet as unknown as Mock;
const textSearchMock = getMusicBrainzIdsByTextSearch as unknown as Mock;

const releaseRequest = (id: string) => `https://musicbrainz.org/ws/2/release/${id}?inc=release-groups+artist-credits&fmt=json`;
const asked = () => getMock.mock.calls.map(([url]) => url as string);

// As MusicBrainz files an album's Apple Music address in one storefront: each linked release twice, to buy and to stream
const onFile = (storefront: string, releaseIds: string[], ended: string[] = []) => ({
    id: `url-${storefront}`,
    resource: `https://music.apple.com/${storefront}/album/${APPLE_ALBUM}`,
    relations: ['purchase for download', 'streaming'].flatMap(type => releaseIds.map(id => ({ type, direction: 'backward', 'target-type': 'release', ended: ended.includes(id), release: { id } })))
});

// Its iTunes Store address, as MusicBrainz still holds an album filed before Apple Music's: each linked release once, to buy
const older = (storefront: string, releaseIds: string[]) => ({
    id: `url-older-${storefront}`,
    resource: `https://itunes.apple.com/${storefront}/album/id${APPLE_ALBUM}`,
    relations: releaseIds.map(id => ({ type: 'purchase for download', direction: 'backward', 'target-type': 'release', ended: false, release: { id } }))
});

// MusicBrainz's answers: for an album's addresses the ones on file, in its own order, and a release under the id asked
function musicBrainzHolds(urls: ReturnType<typeof onFile>[], release = EDITION) {
    getMock.mockImplementation(async (url: string) => {
        if (!url.includes('/ws/2/url?'))
            return { data: { id: url.split('/release/')[1]?.split('?')[0], title: release.title, 'release-group': { id: 'rg-apple', title: release.groupTitle }, 'artist-credit': [{ artist: { id: 'ar-1' } }] } };

        const addresses = new Set([...url.matchAll(/resource=([^&]+)/g)].map(([, address]) => address));
        const found = urls.filter(item => addresses.has(item.resource));

        return { data: { 'url-count': found.length, 'url-offset': 0, urls: found } };
    });
}

describe('getMusicBrainzIds, for an album id that is an Apple Music album id', () => {
    let dir: string;
    const links = () => JSON.parse(readFileSync(join(dir, 'album_musicbrainz_links.json'), 'utf8'));
    const save = (...uris: string[]) => writeFileSync(join(dir, 'spotify_saved_items.json'), JSON.stringify(uris.map(uri => ({ type: 'spotify-playlist', uri, id: uri.split(':').pop() ?? uri, title: 'Mix', image: '' }))));

    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'mb-ids-apple-'));
        process.env.STORAGE_DIR = dir;
        getMock.mockReset();
        textSearchMock.mockReset();
    });

    afterEach(() => { rmSync(dir, { recursive: true, force: true }) });

    it.each([
        ['names no release for an edition of the album itself', 'Sempiternal (Deluxe Edition)', 'Sempiternal', {}, { musicbrainz_release_id: null, musicbrainz_release_required: false }],
        // Filed in the original's group, as a remix single is: the album alone would fetch the original
        ['keeps and requires a release that is another recording than its album', 'Unleashed Beyond', 'Unleashed', { releaseId: 'rel-us', releaseRequired: true }, { musicbrainz_release_id: 'rel-us', musicbrainz_release_required: true }]
    ])("asks for the album's two addresses in the US storefront and for the first release linked to one, caches its album under the id, and %s", async (_case, title, groupTitle, release, cached) => {
        musicBrainzHolds([onFile('us', ['rel-us', 'rel-us-2'])], { title, groupTitle });

        const found = await getMusicBrainzIds(APPLE_ALBUM, 'Artist', 'Album');

        expect(found).toEqual({ status: 'found', releaseGroupId: 'rg-apple', artistId: 'ar-1', ...release });
        expect(asked()).toEqual([US_REQUEST, releaseRequest('rel-us')]);
        expect(textSearchMock).not.toHaveBeenCalled();
        expect(links()).toEqual([expect.objectContaining({ spotify_album_id: APPLE_ALBUM, musicbrainz_release_group_id: 'rg-apple', ...cached })]);
    });

    it("asks for the addresses in each saved Apple Music playlist's storefront too, each storefront once and all in one request, and takes the US one's release when MusicBrainz lists another storefront's first", async () => {
        save(DE_PLAYLIST, 'spotify:playlist:4uLU6hMCjMI75M1A2tKUQC', 'applemusic:playlist:de:pl.u-ZyXw9vUt8Sr', 'applemusic:playlist:us:pl.u-AbCd3fGh1Jk');
        musicBrainzHolds([onFile('de', ['rel-de']), onFile('us', ['rel-us'])]);

        expect(await getMusicBrainzIds(APPLE_ALBUM, 'Artist', 'Album')).toMatchObject({ status: 'found', releaseGroupId: 'rg-apple' });
        expect(asked()).toEqual([US_DE_REQUEST, releaseRequest('rel-us')]);
    });

    it.each([
        ["a saved playlist's storefront, when MusicBrainz has the album under that one alone", [onFile('de', ['rel-de'])], 'rel-de'],
        ["the iTunes Store's older address, when MusicBrainz has the album under that one alone", [older('us', ['rel-old'])], 'rel-old'],
        ["a saved playlist's storefront before the one linked to the US storefront's older address", [older('us', ['rel-old']), onFile('de', ['rel-de'])], 'rel-de']
    ])('takes the release linked to %s', async (_case, urls, expected) => {
        save(DE_PLAYLIST);
        musicBrainzHolds(urls);

        expect(await getMusicBrainzIds(APPLE_ALBUM, 'Artist', 'Album')).toMatchObject({ status: 'found', releaseGroupId: 'rg-apple' });
        expect(asked()).toEqual([US_DE_REQUEST, releaseRequest(expected)]);
    });

    it.each([
        ['the release its link still leads to, when one whose link has ended is listed first', ['rel-ended', 'rel-us'], 'rel-us'],
        ['a release whose link has ended, when the address leads to no other', ['rel-ended'], 'rel-ended']
    ])('asks for %s', async (_case, linked, expected) => {
        musicBrainzHolds([onFile('us', linked, ['rel-ended'])]);

        expect(await getMusicBrainzIds(APPLE_ALBUM, 'Artist', 'Album')).toMatchObject({ status: 'found', releaseGroupId: 'rg-apple' });
        expect(asked()).toEqual([US_REQUEST, releaseRequest(expected)]);
    });

    it('asks for the release another source listed the album by, with no name search, when MusicBrainz has no address of it on file', async () => {
        musicBrainzHolds([]);

        expect(await getMusicBrainzIds(APPLE_ALBUM, 'Artist', 'Album', { otherReleaseId: RELEASE })).toEqual({ status: 'found', releaseGroupId: 'rg-apple', artistId: 'ar-1' });
        expect(asked()).toEqual([US_REQUEST, releaseRequest(RELEASE)]);
        expect(textSearchMock).not.toHaveBeenCalled();
        expect(links()).toEqual([expect.objectContaining({ spotify_album_id: APPLE_ALBUM, musicbrainz_release_group_id: 'rg-apple', musicbrainz_release_id: null })]);
    });

    it('searches by name when MusicBrainz has no address of the album on file, and caches what that finds under the id', async () => {
        musicBrainzHolds([]);
        textSearchMock.mockResolvedValue({ status: 'found', releaseGroupId: 'rg-text', artistId: 'ar-2' });

        expect(await getMusicBrainzIds(APPLE_ALBUM, 'Artist', 'Album')).toMatchObject({ status: 'found', releaseGroupId: 'rg-text' });
        expect(asked()).toEqual([US_REQUEST]);
        expect(textSearchMock).toHaveBeenCalledWith('Artist', 'Album');
        expect(links()).toEqual([expect.objectContaining({ spotify_album_id: APPLE_ALBUM, musicbrainz_release_group_id: 'rg-text' })]);
    });

    it('caches a miss under the id when neither its addresses nor the name search finds the album', async () => {
        musicBrainzHolds([]);
        textSearchMock.mockResolvedValue({ status: 'not-found' });

        expect(await getMusicBrainzIds(APPLE_ALBUM, 'Artist', 'Album')).toEqual({ status: 'not-found' });
        expect(JSON.parse(readFileSync(join(dir, 'album_musicbrainz_misses.json'), 'utf8'))).toEqual([expect.objectContaining({ spotify_album_id: APPLE_ALBUM })]);
    });

    it("answers unavailable, with no other lookup and nothing cached, when MusicBrainz does not answer for the album's addresses", async () => {
        getMock.mockRejectedValue(new AxiosError('Request failed with status code 503', 'ERR_BAD_RESPONSE', undefined, undefined, { status: 503 } as AxiosResponse));

        expect(await getMusicBrainzIds(APPLE_ALBUM, 'Artist', 'Album', { otherReleaseId: RELEASE })).toEqual({ status: 'unavailable' });
        expect(asked()).toEqual([US_REQUEST]);
        expect(textSearchMock).not.toHaveBeenCalled();
        expect(existsSync(join(dir, 'album_musicbrainz_links.json'))).toBe(false);
        expect(existsSync(join(dir, 'album_musicbrainz_misses.json'))).toBe(false);
    });

    // As under a MusicBrainz release id: only Spotify's edition is one to pin
    it("drops the name search's release once a recheck finds it is no longer another recording than its album", async () => {
        musicBrainzHolds([]);
        textSearchMock.mockResolvedValue({ status: 'found', releaseGroupId: 'rg-text', artistId: 'ar-2', releaseId: RELEASE, releaseRequired: true });
        await getMusicBrainzIds(APPLE_ALBUM, 'Artist', 'Album');
        musicBrainzHolds([], { title: 'Unleashed Beyond', groupTitle: 'Unleashed Beyond' });

        await recheckMusicBrainzRelease(APPLE_ALBUM);

        expect(links()).toEqual([expect.objectContaining({ spotify_album_id: APPLE_ALBUM, musicbrainz_release_group_id: 'rg-apple', musicbrainz_release_id: null, musicbrainz_release_required: false })]);
    });
});
