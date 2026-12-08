import { describe, expect, it } from 'vitest';
import type { PlexTrack } from '@spotify-to-plex/plex-music-search/types/PlexTrack';
import type { SearchResponse } from '@spotify-to-plex/plex-music-search/types/SearchResponse';

// The playlist page's helper: the web app has no test runner of its own
const { matchesById } = await import('../../../web/src/helpers/plex/matchesById');

const plexTrack = (id: string): PlexTrack => ({ id, guid: `plex://track/${id}`, title: 'Song', image: '', src: '', artist: { id: 'artist', title: 'Artist' }, duration_ms: 200_000 });
const entry = (id: string, result: PlexTrack[]): SearchResponse => ({ id, artist: 'Artist', title: 'Song', album: 'Album', result });

describe('matchesById', () => {
    it('gives a track listed in two batches the later batch\'s match', () => {
        const byId = matchesById([entry('a', [plexTrack('old')]), entry('b', [plexTrack('2')]), entry('a', [plexTrack('new')])]);

        expect(byId.get('a')?.result.map(track => track.id)).toEqual(['new']);
        expect(byId.get('b')?.result.map(track => track.id)).toEqual(['2']);
    });
});
