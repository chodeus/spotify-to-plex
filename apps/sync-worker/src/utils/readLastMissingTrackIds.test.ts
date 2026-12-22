import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Tidal is the only thing faked: the lists are written and read by the real code
vi.mock('./findMissingTidalTracks', () => ({ findMissingTidalTracks: async () => [] }));
vi.mock('./findMissingTidalAlbums', () => ({ findMissingTidalAlbums: async () => [] }));

const { missingAlbumListsFor, missingListsFor, writeMissingLists } = await import('./missingLists');
const { findMissingTracks } = await import('./findMissingTracks');
const { readLastMissingTrackIds } = await import('./readLastMissingTrackIds');

const SPOTIFY_ID = '4uLU6hMCjMI75M1A2tKUQC';
const RECORDING_MBID = 'e97f805a-ab48-4c52-855e-07049142113d';
const song = (id: string) => ({ id, title: 'Song', album: 'Album', album_id: 'al1', artists: ['Artist'] });

let dir: string;

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'last-missing-'));
    process.env.STORAGE_DIR = dir;
});

afterEach(() => {
    vi.restoreAllMocks();
    rmSync(dir, { recursive: true, force: true });
});

describe('readLastMissingTrackIds', () => {
    it('reads the id of every track the playlists job listed, a Spotify id or not', async () => {
        writeMissingLists('track', await missingListsFor([song(`spotify:track:${SPOTIFY_ID}`), song(RECORDING_MBID)]));

        expect([...readLastMissingTrackIds()]).toEqual([SPOTIFY_ID, RECORDING_MBID]);
    });

    // Its Spotify link is not written, so the link list could not say it was missing
    it('keeps a track with no Spotify id missing while Plex cannot search it', async () => {
        writeMissingLists('track', await missingListsFor([song(RECORDING_MBID)]));
        const unsearched = [{ id: RECORDING_MBID, artist: 'Artist', title: 'Song', album: 'Album', result: [], failed: true }];

        expect(findMissingTracks([song(RECORDING_MBID)], unsearched, readLastMissingTrackIds(), new Map())).toEqual([song(RECORDING_MBID)]);
    });

    it('leaves out the tracks the albums job listed', async () => {
        writeMissingLists('album', await missingAlbumListsFor('1WUQvJMTzdN3MmELwmMJFL', [song(SPOTIFY_ID)]));

        expect(readLastMissingTrackIds().size).toBe(0);
    });

    it('is empty before the first list is written', () => {
        expect(readLastMissingTrackIds().size).toBe(0);
    });

    it('is empty, and says why, when the list does not parse', () => {
        const log = vi.spyOn(console, 'log').mockImplementation(() => { /* expected */ });
        writeFileSync(join(dir, 'missing_tracks_slskd.json'), '[{"spotify_id": "a1"');

        expect(readLastMissingTrackIds().size).toBe(0);
        expect(log).toHaveBeenCalledWith(expect.stringContaining('Failed to parse missing_tracks_slskd.json'));
    });
});
