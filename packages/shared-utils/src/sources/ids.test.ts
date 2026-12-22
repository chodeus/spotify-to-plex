import { describe, expect, it } from 'vitest';
import { isMusicBrainzId, isSourceAlbumId, isSpotifyId } from './ids';

describe('isSpotifyId', () => {
    it('accepts 22 base-62 characters only', () => {
        expect(isSpotifyId('7BXKgh6qHpnNCx3Vkxj8jN')).toBe(true);
        expect(isSpotifyId('7BXKgh6qHpnNCx3Vkxj8j')).toBe(false);
        expect(isSpotifyId('7BXKgh6qHpnNCx3Vkxj8j!')).toBe(false);
        expect(isSpotifyId(42)).toBe(false);
    });
});

describe('isMusicBrainzId', () => {
    it('accepts a UUID in either case only', () => {
        expect(isMusicBrainzId('052bc99d-9c66-4942-a40a-d1ce4e66ddd7')).toBe(true);
        expect(isMusicBrainzId('052BC99D-9C66-4942-A40A-D1CE4E66DDD7')).toBe(true);
        expect(isMusicBrainzId('052bc99d-9c66-4942-a40a-d1ce4e66ddd')).toBe(false);
        expect(isMusicBrainzId('052bc99d9c664942a40ad1ce4e66ddd7')).toBe(false);
        expect(isMusicBrainzId('7BXKgh6qHpnNCx3Vkxj8jN')).toBe(false);
        expect(isMusicBrainzId(undefined)).toBe(false);
    });
});

describe('isSourceAlbumId', () => {
    // The missing lists hold "unknown" for an album no id came with
    it("accepts Spotify's album id and a MusicBrainz release id, and no other text", () => {
        expect(isSourceAlbumId('7BXKgh6qHpnNCx3Vkxj8jN')).toBe(true);
        expect(isSourceAlbumId('052bc99d-9c66-4942-a40a-d1ce4e66ddd7')).toBe(true);
        expect(isSourceAlbumId('unknown')).toBe(false);
        expect(isSourceAlbumId('constructor')).toBe(false);
        expect(isSourceAlbumId(undefined)).toBe(false);
    });
});
