import { describe, expect, it } from 'vitest';
import { isAppleMusicId, isMusicBrainzId, isSourceAlbumId, isSpotifyId } from './ids';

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

describe('isAppleMusicId', () => {
    it('accepts digits only, and never as many as a Spotify id has characters', () => {
        expect(isAppleMusicId('6822497774')).toBe(true);
        expect(isAppleMusicId('1')).toBe(true);
        expect(isAppleMusicId('12345678901234567890')).toBe(true);
        expect(isAppleMusicId('1234567890123456789012')).toBe(false);
        expect(isSpotifyId('1234567890123456789012')).toBe(true);
        expect(isAppleMusicId('pl.6822497774')).toBe(false);
        expect(isAppleMusicId('6822497774\n')).toBe(false);
        expect(isAppleMusicId('')).toBe(false);
        expect(isAppleMusicId(6_822_497_774)).toBe(false);
    });
});

describe('isSourceAlbumId', () => {
    // The missing lists hold "unknown" for an album no id came with
    it("accepts Spotify's album id, a MusicBrainz release id and Apple Music's album id, and no other text", () => {
        expect(isSourceAlbumId('7BXKgh6qHpnNCx3Vkxj8jN')).toBe(true);
        expect(isSourceAlbumId('052bc99d-9c66-4942-a40a-d1ce4e66ddd7')).toBe(true);
        expect(isSourceAlbumId('1440935467')).toBe(true);
        expect(isSourceAlbumId('unknown')).toBe(false);
        expect(isSourceAlbumId('constructor')).toBe(false);
        expect(isSourceAlbumId(undefined)).toBe(false);
    });
});
