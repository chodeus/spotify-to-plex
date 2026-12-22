import { describe, expect, it } from 'vitest';
import { musicBrainzReleaseEditUrl, harmonyImportUrl, isMusicBrainzId, isSpotifyId, musicBrainzReleaseGroupUrl, musicBrainzSearchUrl } from './importLinks';

describe('harmonyImportUrl', () => {
    // The form Harmony's own page submits: the release url, then every provider to combine
    it('links Harmony to the Spotify album, url-encoded, with a region and every provider', () => {
        expect(harmonyImportUrl('1WUQvJMTzdN3MmELwmMJFL')).toBe('https://harmony.pulsewidth.org.uk/release?url=https%3A%2F%2Fopen.spotify.com%2Falbum%2F1WUQvJMTzdN3MmELwmMJFL&gtin=&region=US&musicbrainz=&discogs=&deezer=&spotify=&tidal=&qobuz=&beatport=');
        expect(harmonyImportUrl('72PfrevnGAsfQXknMYKGVu', 'GB,US')).toContain('&region=GB%2CUS&');
    });

    // The Lidarr sync logs "unknown" for albums it cannot key; a uri or url is not a bare id either
    it('gives no link without a bare album id', () => {
        expect(harmonyImportUrl(undefined)).toBeUndefined();
        expect(harmonyImportUrl('unknown')).toBeUndefined();
        expect(harmonyImportUrl('spotify:album:72PfrevnGAsfQXknMYKGVu')).toBeUndefined();
        expect(harmonyImportUrl('https://open.spotify.com/album/72PfrevnGAsfQXknMYKGVu')).toBeUndefined();
    });
});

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

describe('musicBrainzSearchUrl', () => {
    it('searches release groups by album and artist', () => {
        const url = new URL(musicBrainzSearchUrl('Locked Years', 'Deathwish'));
        expect(url.origin + url.pathname).toBe('https://musicbrainz.org/search');
        expect(url.searchParams.get('query')).toBe('Deathwish Locked Years');
        expect(url.searchParams.get('type')).toBe('release_group');
    });
});

describe('musicBrainzReleaseGroupUrl', () => {
    it("links the release group's page", () => {
        expect(musicBrainzReleaseGroupUrl('052bc99d-9c66-4942-a40a-d1ce4e66ddd7')).toBe('https://musicbrainz.org/release-group/052bc99d-9c66-4942-a40a-d1ce4e66ddd7');
    });
});

describe('musicBrainzReleaseEditUrl', () => {
    it("links the release's edit page", () => {
        expect(musicBrainzReleaseEditUrl('386221ed-e25e-41cc-9e22-b9f7cac1626c')).toBe('https://musicbrainz.org/release/386221ed-e25e-41cc-9e22-b9f7cac1626c/edit');
    });
});
