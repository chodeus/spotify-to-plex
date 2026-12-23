import axios from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadExternalPlaylist } from './loadExternalPlaylist';

describe('loadExternalPlaylist', () => {
    const get = vi.spyOn(axios, 'get');

    beforeEach(() => {
        // A reset spy calls the real axios again: every test that expects no request still gets none
        get.mockReset().mockRejectedValue(new Error('no answer set for this request'));
    });

    it("asks Apple Music for the playlist of an Apple Music uri, in the uri's storefront", async () => {
        await expect(loadExternalPlaylist('applemusic:playlist:de:pl.u-AbCd3fGh1Jk')).rejects.toThrow('Apple Music could not be read for playlist pl.u-AbCd3fGh1Jk: no answer set for this request');
        expect(get.mock.calls.map(([url]) => url)).toEqual(['https://music.apple.com/de/playlist/pl.u-AbCd3fGh1Jk']);
    });

    it('refuses an Apple Music uri that names no playlist, and gives its caller no reason to ask Spotify', async () => {
        await expect(loadExternalPlaylist('applemusic:playlist:us')).rejects.toThrow('Not an Apple Music playlist: us/');
        expect(get).not.toHaveBeenCalled();
    });

    it('asks ListenBrainz for the playlist of a ListenBrainz uri', async () => {
        await expect(loadExternalPlaylist('listenbrainz:playlist:7f3d1c2a-9b4e-4c1d-8a6f-2e5b9c0d4a71')).rejects.toThrow('ListenBrainz could not be read for playlist 7f3d1c2a-9b4e-4c1d-8a6f-2e5b9c0d4a71: no answer set for this request');
    });

    it('gives nothing for a Spotify uri, and asks nothing', async () => {
        await expect(loadExternalPlaylist('spotify:playlist:4uLU6hMCjMI75M1A2tKUQC')).resolves.toBeUndefined();
        expect(get).not.toHaveBeenCalled();
    });
});
