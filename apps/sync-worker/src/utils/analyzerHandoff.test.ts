import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Track } from '@spotify-to-plex/shared-types/spotify/Track';

// The web app's hand-over of a track to its analyzer page; the web app has no test runner of its own. Faked: the browser's localStorage
const { ANALYZER_TRACK_ID_KEY, handToAnalyzer, trackToAnalyze } = await import('../../../web/src/helpers/analyzerHandoff');

const RECORDING = '863dd3b3-c525-427c-a0fb-faa75b1dde37';
const NOT_HANDED = 'Only a Spotify track can be looked up by its id. A track from another source is analyzed from its playlist page, with the "Song not found" icon on its row.';
const listenBrainzTrack: Track = { id: RECORDING, title: 'Can You Feel My Heart', album: 'Sempiternal', artists: ['Bring Me the Horizon'], album_id: 'unknown' };
const spotifyTrack: Track = { ...listenBrainzTrack, id: '4uLU6hMCjMI75M1A2tKUQC', album_id: '1uWGSkIRImWx5uDtlWnZPc' };

let stored: Map<string, string>;
const fromSpotify = vi.fn<(id: string) => Promise<Track>>();

beforeEach(() => {
    stored = new Map();
    vi.stubGlobal('localStorage', {
        getItem: (key: string) => stored.get(key) ?? null,
        setItem: (key: string, value: string) => { stored.set(key, value) }
    });
    fromSpotify.mockReset().mockResolvedValue(spotifyTrack);
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('the hand-over of a track to the analyzer page', () => {
    it("gives the handed track for its id without asking Spotify, and puts the id in the page's field", async () => {
        handToAnalyzer(listenBrainzTrack);

        expect(stored.get(ANALYZER_TRACK_ID_KEY)).toBe(RECORDING);
        expect(await trackToAnalyze(RECORDING, fromSpotify)).toEqual(listenBrainzTrack);
        expect(fromSpotify).not.toHaveBeenCalled();
    });

    it('asks Spotify for an id that is not the handed track\'s', async () => {
        handToAnalyzer(listenBrainzTrack);

        expect(await trackToAnalyze(spotifyTrack.id, fromSpotify)).toEqual(spotifyTrack);
        expect(fromSpotify).toHaveBeenCalledWith(spotifyTrack.id);
    });

    it('says how to analyze a MusicBrainz recording that was not handed over, and does not ask Spotify for it', async () => {
        handToAnalyzer(spotifyTrack);

        await expect(trackToAnalyze(RECORDING, fromSpotify)).rejects.toThrow(NOT_HANDED);
        expect(fromSpotify).not.toHaveBeenCalled();
    });

    it('says how to analyze an Apple Music song that was not handed over, and gives the handed one', async () => {
        const appleMusicTrack: Track = { ...listenBrainzTrack, id: '6822497774', album_id: '6822497770' };

        await expect(trackToAnalyze(appleMusicTrack.id, fromSpotify)).rejects.toThrow(NOT_HANDED);
        handToAnalyzer(appleMusicTrack);
        expect(await trackToAnalyze(appleMusicTrack.id, fromSpotify)).toEqual(appleMusicTrack);
        expect(fromSpotify).not.toHaveBeenCalled();
    });

    it('keeps an earlier handed track for the tab opened with it, up to the last 50', async () => {
        const later = Array.from({ length: 50 }, (_, n) => ({ ...listenBrainzTrack, id: `00000000-0000-4000-8000-0000000000${10 + n}` }));
        handToAnalyzer(listenBrainzTrack);
        later.slice(0, 49).forEach(handToAnalyzer);
        handToAnalyzer(later[0]!);

        expect(await trackToAnalyze(RECORDING, fromSpotify)).toEqual(listenBrainzTrack);
        handToAnalyzer(later[49]!);
        await expect(trackToAnalyze(RECORDING, fromSpotify)).rejects.toThrow(NOT_HANDED);
        expect(await trackToAnalyze(later[1]!.id, fromSpotify)).toEqual(later[1]);
    });

    it.each(['{not json', '{"id":"x"}', '[null]'])('asks Spotify when what the browser holds is not a list of tracks: %s', async held => {
        stored.set('spotify-test-tracks', held);

        expect(await trackToAnalyze(spotifyTrack.id, fromSpotify)).toEqual(spotifyTrack);
        handToAnalyzer(spotifyTrack);
        expect(JSON.parse(stored.get('spotify-test-tracks') ?? '')).toEqual([spotifyTrack]);
    });
});
