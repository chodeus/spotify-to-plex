import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import axios, { AxiosError, type AxiosResponse } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { musicBrainzGet } from './utils/musicBrainzGet';
import { getMusicBrainzIdsByTextSearch } from './getMusicBrainzIdsByTextSearch';
import { getMusicBrainzIds, recheckMusicBrainzRelease } from './getMusicBrainzIds';

vi.mock('./utils/musicBrainzGet', () => ({ musicBrainzGet: vi.fn() }));
vi.mock('./getMusicBrainzIdsByTextSearch', () => ({ getMusicBrainzIdsByTextSearch: vi.fn() }));

const APPLE_ALBUM = '1440935467';
const SPOTIFY_ALBUM = '5Z9iiGl2FcIfa3BMiv6OIw';
const RELEASE = '386221ed-e25e-41cc-9e22-b9f7cac1626c';
const US_REQUEST = 'https://musicbrainz.org/ws/2/url?resource=https://music.apple.com/us/album/1440935467&resource=https://itunes.apple.com/us/album/id1440935467&fmt=json&inc=release-rels';
const US_DE_REQUEST = 'https://musicbrainz.org/ws/2/url?resource=https://music.apple.com/us/album/1440935467&resource=https://music.apple.com/de/album/1440935467&resource=https://itunes.apple.com/us/album/id1440935467&resource=https://itunes.apple.com/de/album/id1440935467&fmt=json&inc=release-rels';
const DE_PLAYLIST = 'applemusic:playlist:de:pl.u-AbCd3fGh1Jk';
const EDITION = { title: 'Sempiternal (Deluxe Edition)', groupTitle: 'Sempiternal' };
const getMock = musicBrainzGet as unknown as Mock;
const textSearchMock = getMusicBrainzIdsByTextSearch as unknown as Mock;

// The error axios itself throws for an answer with this status, as the real isTransientError reads it
const answeredWith = (status: number) => new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_RESPONSE', undefined, undefined, { status } as AxiosResponse);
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

// Apple's lookup, as it answers for an album id: the album with the artist it is filed under, or no result
const appleNames = (artist?: string) => ({ data: { resultCount: artist ? 1 : 0, results: artist ? [{ wrapperType: 'collection', collectionType: 'Album', collectionId: Number(APPLE_ALBUM), artistName: artist }] : [] } });
const appleLookup = (storefront: string) => `https://itunes.apple.com/lookup?id=${APPLE_ALBUM}&country=${storefront}`;

describe('getMusicBrainzIds, for an album id that is an Apple Music album id', () => {
    let dir: string;
    const appleGet = vi.spyOn(axios, 'get');
    const links = () => JSON.parse(readFileSync(join(dir, 'album_musicbrainz_links.json'), 'utf8'));
    const misses = () => JSON.parse(readFileSync(join(dir, 'album_musicbrainz_misses.json'), 'utf8'));
    const save = (...uris: string[]) => writeFileSync(join(dir, 'spotify_saved_items.json'), JSON.stringify(uris.map(uri => ({ type: 'spotify-playlist', uri, id: uri.split(':').pop() ?? uri, title: 'Mix', image: '' }))));

    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'mb-ids-apple-'));
        process.env.STORAGE_DIR = dir;
        getMock.mockReset();
        textSearchMock.mockReset();
        // A reset spy calls the real axios again, so each test starts with an Apple that has no such album
        appleGet.mockReset().mockResolvedValue(appleNames());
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

    it("searches by the listing's names when MusicBrainz has no address of the album on file, caches what that finds under the id, and asks Apple nothing", async () => {
        musicBrainzHolds([]);
        textSearchMock.mockResolvedValue({ status: 'found', releaseGroupId: 'rg-text', artistId: 'ar-2' });

        expect(await getMusicBrainzIds(APPLE_ALBUM, 'Artist', 'Album')).toMatchObject({ status: 'found', releaseGroupId: 'rg-text' });
        expect(asked()).toEqual([US_REQUEST]);
        expect(textSearchMock.mock.calls).toEqual([['Artist', 'Album']]);
        expect(appleGet).not.toHaveBeenCalled();
        expect(links()).toEqual([expect.objectContaining({ spotify_album_id: APPLE_ALBUM, musicbrainz_release_group_id: 'rg-text' })]);
    });

    it("searches once more, by the artist Apple files the album under, when the listing's names find nothing: Apple is asked in each storefront until one has the album, and what the search finds is cached under the id", async () => {
        save(DE_PLAYLIST, 'applemusic:playlist:fr:pl.u-AbCd3fGh1Jk');
        musicBrainzHolds([]);
        appleGet.mockResolvedValueOnce(appleNames()).mockResolvedValueOnce(appleNames('Album Artist'));
        textSearchMock.mockResolvedValueOnce({ status: 'not-found' }).mockResolvedValueOnce({ status: 'found', releaseGroupId: 'rg-text', artistId: 'ar-2' });

        expect(await getMusicBrainzIds(APPLE_ALBUM, 'Guest', 'Album')).toMatchObject({ status: 'found', releaseGroupId: 'rg-text' });
        expect(appleGet.mock.calls.map(([url]) => url)).toEqual([appleLookup('us'), appleLookup('de')]);
        expect(textSearchMock.mock.calls).toEqual([['Guest', 'Album'], ['Album Artist', 'Album']]);
        expect(links()).toEqual([expect.objectContaining({ spotify_album_id: APPLE_ALBUM, musicbrainz_release_group_id: 'rg-text' })]);
    });

    it.each([
        ['Apple has no such album', undefined, 1],
        ["Apple files it under the listing's artist, in another case", 'ARTIST', 1],
        ["the search by Apple's artist finds nothing either", 'Album Artist', 2]
    ])("caches a miss under the id when neither the album's addresses nor its names find it and %s", async (_case, appleArtist, searches) => {
        musicBrainzHolds([]);
        appleGet.mockResolvedValue(appleNames(appleArtist));
        textSearchMock.mockResolvedValue({ status: 'not-found' });

        expect(await getMusicBrainzIds(APPLE_ALBUM, 'Artist', 'Album')).toEqual({ status: 'not-found' });
        expect(textSearchMock).toHaveBeenCalledTimes(searches);
        expect(misses()).toEqual([expect.objectContaining({ spotify_album_id: APPLE_ALBUM })]);
    });

    it("caches no miss when the listing's names find nothing and Apple does not answer: the next run asks again, and finds the album under Apple's artist", async () => {
        const log = vi.spyOn(console, 'log').mockImplementation(() => { /* expected */ });
        musicBrainzHolds([]);
        appleGet.mockRejectedValueOnce(answeredWith(403)).mockResolvedValue(appleNames('Album Artist'));
        textSearchMock.mockImplementation(async (artist: string) => (artist === 'Album Artist' ? { status: 'found', releaseGroupId: 'rg-text', artistId: 'ar-2' } : { status: 'not-found' }));

        expect(await getMusicBrainzIds(APPLE_ALBUM, 'Guest', 'Album')).toEqual({ status: 'not-found' });
        expect(existsSync(join(dir, 'album_musicbrainz_misses.json'))).toBe(false);
        expect(await getMusicBrainzIds(APPLE_ALBUM, 'Guest', 'Album')).toMatchObject({ status: 'found', releaseGroupId: 'rg-text' });
        expect(textSearchMock.mock.calls).toEqual([['Guest', 'Album'], ['Guest', 'Album'], ['Album Artist', 'Album']]);
        log.mockRestore();
    });

    // Through the real search and its match: under Various Artists they take any compilation of the title
    it("takes no album the search by Apple's artist finds under MusicBrainz's Various Artists, and caches a miss under the id", async () => {
        const { getMusicBrainzIdsByTextSearch: search } = await vi.importActual<typeof import('./getMusicBrainzIdsByTextSearch')>('./getMusicBrainzIdsByTextSearch');
        textSearchMock.mockImplementation(search);
        appleGet.mockResolvedValue(appleNames('Various Artists'));
        const compilation = { id: 'rg-other', title: 'Road Hits 85', 'artist-credit': [{ name: 'Various Artists', artist: { id: '89ad4ac3-39f7-470e-963a-56509c546377', name: 'Various Artists' } }], 'secondary-types': ['Compilation'] };
        getMock.mockImplementation(async (url: string) => ({ data: url.includes('/ws/2/url?') ? { 'url-count': 0, 'url-offset': 0, urls: [] } : { 'release-groups': [compilation], releases: [] } }));

        expect(await getMusicBrainzIds(APPLE_ALBUM, 'Guest', 'Road Hits 85')).toEqual({ status: 'not-found' });
        // The one request that found it: the first of the search under Apple's artist
        expect(asked().filter(url => url.includes('Various%20Artists'))).toHaveLength(1);
        expect(existsSync(join(dir, 'album_musicbrainz_links.json'))).toBe(false);
        expect(misses()).toEqual([expect.objectContaining({ spotify_album_id: APPLE_ALBUM })]);
    });

    it.each([
        ["by the listing's names, and asks Apple nothing", [{ status: 'unavailable' }], 0],
        ["by Apple's artist", [{ status: 'not-found' }, { status: 'unavailable' }], 1]
    ])('answers unavailable, with nothing cached, when MusicBrainz does not answer the search %s', async (_case, answers, appleCalls) => {
        musicBrainzHolds([]);
        appleGet.mockResolvedValue(appleNames('Album Artist'));
        answers.forEach(answer => textSearchMock.mockResolvedValueOnce(answer));

        expect(await getMusicBrainzIds(APPLE_ALBUM, 'Guest', 'Album')).toEqual({ status: 'unavailable' });
        expect(appleGet).toHaveBeenCalledTimes(appleCalls);
        expect(textSearchMock).toHaveBeenCalledTimes(answers.length);
        expect(existsSync(join(dir, 'album_musicbrainz_links.json'))).toBe(false);
        expect(existsSync(join(dir, 'album_musicbrainz_misses.json'))).toBe(false);
    });

    // In MusicBrainz's real answers for these: a 404 for the one address, and for the release
    it.each([['a Spotify album', SPOTIFY_ALBUM], ['a ListenBrainz release', RELEASE]])('asks Apple nothing about %s that its names do not find, and caches the miss', async (_kind, albumId) => {
        getMock.mockRejectedValue(answeredWith(404));
        textSearchMock.mockResolvedValue({ status: 'not-found' });

        expect(await getMusicBrainzIds(albumId, 'Artist', 'Album')).toEqual({ status: 'not-found' });
        expect(textSearchMock).toHaveBeenCalledTimes(1);
        expect(appleGet).not.toHaveBeenCalled();
        expect(misses()).toEqual([expect.objectContaining({ spotify_album_id: albumId })]);
    });

    it("answers unavailable, with no other lookup and nothing cached, when MusicBrainz does not answer for the album's addresses", async () => {
        getMock.mockRejectedValue(answeredWith(503));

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
