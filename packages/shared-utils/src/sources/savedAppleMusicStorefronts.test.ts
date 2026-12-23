import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { savedAppleMusicStorefronts } from './savedAppleMusicStorefronts';

describe('savedAppleMusicStorefronts', () => {
    let dir: string;
    const save = (content: string) => writeFileSync(join(dir, 'spotify_saved_items.json'), content);
    const items = (...uris: string[]) => JSON.stringify(uris.map(uri => ({ type: 'spotify-playlist', uri, id: uri.split(':').pop() ?? uri, title: 'Mix', image: '' })));

    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'saved-storefronts-'));
        process.env.STORAGE_DIR = dir;
    });

    afterEach(() => { rmSync(dir, { recursive: true, force: true }) });

    it('gives none before anything is saved, and none for an emptied list', () => {
        expect(savedAppleMusicStorefronts()).toEqual([]);

        save('[]');

        expect(savedAppleMusicStorefronts()).toEqual([]);
    });

    it("gives each saved Apple Music playlist's storefront once, in the order saved, and none for an item of another source", () => {
        save(items(
            'applemusic:playlist:de:pl.u-AbCd3fGh1Jk',
            'spotify:playlist:4uLU6hMCjMI75M1A2tKUQC',
            'applemusic:playlist:us:pl.f4d106fed2bd41149aaacabb233eb5eb',
            'listenbrainz:playlist:863dd3b3-c525-427c-a0fb-faa75b1dde37',
            'applemusic:playlist:de:pl.u-ZyXw9vUt8Sr'
        ));

        expect(savedAppleMusicStorefronts()).toEqual(['de', 'us']);
    });

    it.each([
        'applemusic:playlist:usa:pl.u-AbCd3fGh1Jk',
        'applemusic:playlist:DE:pl.u-AbCd3fGh1Jk',
        'applemusic:playlist:de',
        'applemusic:playlist:de:6822497770'
    ])('gives no storefront for a uri no Apple Music playlist has: %s', uri => {
        save(items(uri));

        expect(savedAppleMusicStorefronts()).toEqual([]);
    });

    it('throws for a saved items file that cannot be read', () => {
        save('[{"type": "spotify-playlist", "uri": "applemusic:playl');

        expect(() => savedAppleMusicStorefronts()).toThrow(SyntaxError);
    });
});
