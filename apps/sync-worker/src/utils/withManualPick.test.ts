import { describe, expect, it } from 'vitest';
import type { PlexTrack } from '@spotify-to-plex/plex-music-search/types/PlexTrack';
import type { SearchResponse } from '@spotify-to-plex/plex-music-search/types/SearchResponse';

// The playlist page's helper: the web app has no test runner of its own
const { withManualPick } = await import('../../../web/src/helpers/plex/withManualPick');

const plexTrack = (id: string): PlexTrack => ({ id, guid: `plex://track/${id}`, title: 'Song', image: '', src: '', artist: { id: 'artist', title: 'Artist' }, duration_ms: 200_000 });
const entry = (id: string, result: PlexTrack[]): SearchResponse => ({ id, artist: 'Artist', title: 'Song', album: 'Album', result });

describe('withManualPick', () => {
    it('puts a song from the search by hand in place of the matches of its track only', () => {
        const tracks = [entry('a', [plexTrack('/library/metadata/1'), plexTrack('/library/metadata/2')]), entry('b', [plexTrack('/library/metadata/3')])];

        expect(withManualPick(tracks, entry('a', [plexTrack('/library/metadata/9')]))).toEqual([
            entry('a', [plexTrack('/library/metadata/9')]),
            entry('b', [plexTrack('/library/metadata/3')])
        ]);
    });

    it('marks a pick that is one of the matches, and keeps the others to pick from', () => {
        const [first, second] = [plexTrack('/library/metadata/1'), plexTrack('/library/metadata/2')];
        const picked = withManualPick([entry('a', [first, second])], entry('a', [second]));

        expect(picked).toEqual([{ ...entry('a', [first, second]), picked: second.id }]);
        expect(withManualPick(picked, entry('a', [first]))).toEqual([{ ...entry('a', [first, second]), picked: first.id }]);
    });

    it('forgets the marked match when a song from the search by hand takes its place', () => {
        const marked = withManualPick([entry('a', [plexTrack('/library/metadata/1'), plexTrack('/library/metadata/2')])], entry('a', [plexTrack('/library/metadata/2')]));

        expect(withManualPick(marked, entry('a', [plexTrack('/library/metadata/9')]))).toEqual([entry('a', [plexTrack('/library/metadata/9')])]);
    });

    it('gives a track Plex did not answer for an entry, so the page counts it as loaded', () => {
        const tracks = [entry('b', [plexTrack('/library/metadata/3')])];

        expect(withManualPick(tracks, entry('a', [plexTrack('/library/metadata/9')]))).toEqual([
            entry('b', [plexTrack('/library/metadata/3')]),
            entry('a', [plexTrack('/library/metadata/9')])
        ]);
    });
});
