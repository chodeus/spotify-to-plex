import axios, { AxiosError, CanceledError } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';

// The web app has no test runner, so its missing-songs helpers run here
const { sendToSlskd } = await import('../../../web/src/helpers/sendToSlskd');
const { albumsOf } = await import('../../../web/src/helpers/lidarrAlbums');
const { songEntries } = await import('../../../web/src/helpers/songEntries');
const { sortByTidal } = await import('../../../web/src/helpers/tidalLinks');

const song = { id: 'a', title: 'Some Song', artists: ['Some Band', 'Guest'], album: 'Some Album', album_id: 'album-1' };

describe('sendToSlskd', () => {
    const { signal } = new AbortController();
    const files = Array.from({ length: 12 }, (_, index) => ({ username: `user-${index}`, filename: String.raw`Music\Some Band\01 Some Song.flac`, size: 1, extension: 'flac', matching: {} }));
    const queries = [{ approach: 'normal' }, { approach: 'normal' }, { approach: 'trim' }];

    afterEach(() => { vi.restoreAllMocks() });

    it('queues the best files and names the one that SLSKD took', async () => {
        const post = vi.spyOn(axios, 'post')
            .mockResolvedValueOnce({ data: [{ result: files, queries }] })
            .mockResolvedValueOnce({ data: { file: { filename: files[1]?.filename, username: 'user-1' } } });

        expect(await sendToSlskd(song, signal)).toEqual({
            sent: true,
            title: 'Sent to SLSKD',
            text: '01 Some Song.flac, from user user-1',
            details: [String.raw`File: Music\Some Band\01 Some Song.flac`, '12 files matched. 3 searches tried (normal, trim).']
        });
        const [url, body] = post.mock.calls[1] ?? [];
        expect(url).toBe('/api/slskd/queue');
        expect(body).toMatchObject({ track: { title: 'Some Song', artist: 'Some Band', album: 'Some Album' } });
        expect((body as { files: { username: string }[] }).files.map(({ username }) => username)).toEqual(files.slice(0, 10).map(({ username }) => username));
    });

    it('tells a song that nobody shares from one that SLSKD did not search for', async () => {
        vi.spyOn(axios, 'post')
            .mockResolvedValueOnce({ data: [{ result: [], queries: [{ approach: 'normal' }] }] })
            .mockResolvedValueOnce({ data: [{ result: [], queries: [], failed: true }] });

        expect(await sendToSlskd(song, signal)).toEqual({ sent: false, title: 'No match found on SLSKD', text: '1 search tried (normal).' });
        expect(await sendToSlskd(song, signal)).toEqual({ sent: false, title: 'Not sent to SLSKD', text: 'SLSKD did not answer every search. Try again in a moment.' });
    });

    it('says why the file could not be queued', async () => {
        vi.spyOn(axios, 'post')
            .mockResolvedValueOnce({ data: [{ result: files, queries }] })
            .mockRejectedValueOnce(new AxiosError('Request failed', undefined, undefined, undefined, { data: { error: 'Failed to queue download. File not shared' } } as never));

        expect(await sendToSlskd(song, signal)).toEqual({ sent: false, title: 'Not sent to SLSKD', text: 'Failed to queue download. File not shared' });
    });

    it('has no outcome when it is stopped', async () => {
        vi.spyOn(axios, 'post').mockRejectedValue(new CanceledError());

        expect(await sendToSlskd(song, signal)).toBeUndefined();
    });
});

it('tells the two places of one song in a playlist apart', () => {
    expect(songEntries([song, { ...song, id: 'b' }, song]).map(({ key }) => key)).toEqual(['a#0', 'b#0', 'a#1']);
});

it('sends each known album to Lidarr once, under its album artist', () => {
    const sent = albumsOf([
        { ...song, artists: ['Tyler'], album_artist: 'Tyler, The Creator' },
        { ...song, id: 'b', artists: ['Tyler'], album_artist: 'Tyler, The Creator' },
        { ...song, id: 'c', album: 'Another Album', album_id: 'album-2' },
        { ...song, id: 'd', album_id: 'unknown' },
        { ...song, id: 'e', album_id: '' }
    ]);

    expect(sent).toEqual([
        { artist_name: 'Tyler, The Creator', album_name: 'Some Album', spotify_album_id: 'album-1' },
        { artist_name: 'Some Band', album_name: 'Another Album', spotify_album_id: 'album-2' }
    ]);
});

it('sends two albums of one name each, and a compilation once', () => {
    const [weezer, pinkerton] = ['a', 'b'].map(id => ({ ...song, id, artists: ['Weezer'], album: 'Weezer', album_id: id.padEnd(22, '0') }));
    const compilation = ['First', 'Second'].map(artist => ({ ...song, id: artist, artists: [artist], album: 'Road Songs', album_id: '1440935467' }));

    expect(albumsOf([weezer!, pinkerton!, ...compilation])).toEqual([
        { artist_name: 'Weezer', album_name: 'Weezer', spotify_album_id: weezer!.album_id },
        { artist_name: 'Weezer', album_name: 'Weezer', spotify_album_id: pinkerton!.album_id },
        { artist_name: 'First', album_name: 'Road Songs', spotify_album_id: '1440935467' }
    ]);
});

it('sorts the songs by what Tidal said, and asks once for a song that is there twice', () => {
    const songs = ['linked', 'lacking', 'new', 'new', 'linked'].map(id => ({ ...song, id }));
    const { linked, notThere, notAsked } = sortByTidal(songs, new Map([['linked', ['1']], ['lacking', []]]));

    expect([linked, notThere, notAsked].map(group => group.map(({ id }) => id))).toEqual([['linked', 'linked'], ['lacking'], ['new']]);
});
