import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@spotify-to-plex/http-client/AxiosRequest', () => ({ AxiosRequest: { get: vi.fn() } }));

const { findItemPlaylist } = await import('@spotify-to-plex/plex-helpers/playlist/findItemPlaylist');
const { AxiosRequest } = await import('@spotify-to-plex/http-client/AxiosRequest');

const plex = { uri: 'http://plex.test:32400', token: 'token' };
let dir: string;
const write = (name: string, data: unknown) => { writeFileSync(join(dir, name), JSON.stringify(data)) };
const records = (...data: [id: string, key: string, type?: string][]) => write('playlists.json', { data: data.map(([id, key, type = 'playlist']) => ({ type, id, plex: key })) });
const saved = (...items: [id: string, title: string, type?: string][]) => write('spotify_saved_items.json', items.map(([id, title, type = 'spotify-playlist']) => ({ type, id, title })));
const inPlex = (...items: [ratingKey: string, title: string][]) => vi.mocked(AxiosRequest.get).mockResolvedValue({ data: { MediaContainer: { size: items.length, ...(items.length > 0 ? { Metadata: items.map(([ratingKey, title]) => ({ ratingKey, title })) } : {}) } } } as never);

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'find-item-playlist-'));
    process.env.STORAGE_DIR = dir;
});
afterEach(() => { rmSync(dir, { recursive: true, force: true }) });

describe('findItemPlaylist', () => {
    // A Plex Home user with no playlists yet: Plex leaves Metadata out
    it('finds nothing, rather than failing, in an account with no playlists', async () => {
        saved(['new', 'Mix']);
        records(['new', '900']);
        inPlex();

        expect(await findItemPlaylist(plex, 'new')).toBeUndefined();
    });

    it("finds the item's recorded playlist, whatever its title and whoever else has the item's title", async () => {
        saved(['new', 'Mix']);
        records(['gone', '800'], ['new', '900']);
        inPlex(['800', 'Mix'], ['900', 'Renamed in Plex']);

        expect(await findItemPlaylist(plex, 'new')).toEqual({ ratingKey: '900', title: 'Renamed in Plex' });
    });

    it.each([
        ['one made for a removed item with this title', [['gone', '800']], [['new', 'Mix']], '800'],
        ['that one too when its own was deleted in Plex', [['gone', '800'], ['new', '700']], [['new', 'Mix']], '800'],
        ['not the one of an item still in the app', [['other', '800']], [['new', 'Mix'], ['other', 'Mix']], undefined],
        ['not one this app has no record of', [['gone', '100']], [['new', 'Mix']], undefined],
        ['not one with another title', [['gone', '800']], [['new', 'Mix 2']], undefined],
        ["not a removed album's, for a playlist", [['gone', '800', 'spotify-album']], [['new', 'Mix']], undefined],
        ["not a removed playlist's, for an album", [['gone', '800']], [['new', 'Mix', 'spotify-album']], undefined],
        ["a removed album's, for an album", [['gone', '800', 'spotify-album']], [['new', 'Mix', 'spotify-album']], '800'],
        ['one whose title differs in case and spacing only', [['gone', '800']], [['new', 'mix ']], '800'],
        ['none for an item that is not in the app', [['gone', '800']], [['other', 'Mix']], undefined]
    ] as [string, [string, string, string?][], [string, string, string?][], string | undefined][])('finds %s', async (_name, recorded, items, found) => {
        saved(...items);
        records(...recorded);
        inPlex(['800', 'Mix']);

        const playlist = await findItemPlaylist(plex, 'new');

        expect(playlist?.ratingKey).toBe(found);
    });

    it('takes nothing over for an item that was added because it was played', async () => {
        write('spotify_saved_items.json', [{ type: 'spotify-playlist', id: 'new', title: 'Mix', played: true }]);
        records(['gone', '800']);
        inPlex(['800', 'Mix']);

        expect(await findItemPlaylist(plex, 'new')).toBeUndefined();
    });

    it('takes nothing over when the list of items is gone', async () => {
        records(['gone', '800']);
        inPlex(['800', 'Mix']);

        expect(await findItemPlaylist(plex, 'new')).toBeUndefined();
    });
});
