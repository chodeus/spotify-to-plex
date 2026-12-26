import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clearMissingFromMusicBrainz, clearUnmapped, listedUnmapped, pruneUnmapped, readUnmappedAlbums, recordAwaitingLidarr, recordListing, recordUnmapped, setUnmappedDismissed, touchAwaitingLidarr, touchListing, touchUnmapped, updateUnmappedAlbums } from './unmappedAlbums';

const ID = '72PfrevnGAsfQXknMYKGVu';
const OTHER = '4aawyAB9vmqN3uQ7FjRGTy';
const deathwish = { spotify_album_id: ID, artist_name: 'Locked Years', album_name: 'Deathwish' };

describe('recordUnmapped', () => {
    it('adds an album, then counts each further failed check and keeps first_seen', () => {
        const once = recordUnmapped({}, deathwish, 100);
        expect(once[ID]).toEqual({ ...deathwish, first_seen: 100, last_checked: 100, attempts: 1, stage: 'musicbrainz' });

        const twice = recordUnmapped(once, deathwish, 200);
        expect(twice[ID]).toMatchObject({ first_seen: 100, last_checked: 200, attempts: 2 });
    });

    it('keeps a dismissal across later runs', () => {
        const dismissed = setUnmappedDismissed(recordUnmapped({}, deathwish, 100), ID, true);
        expect(recordUnmapped(dismissed, deathwish, 200)[ID]?.dismissed).toBe(true);
    });

    // A ListenBrainz track's album id is a MusicBrainz release id, an Apple Music track's is digits
    it.each([['a MusicBrainz release id', '1637ac31-0dde-4552-8701-269d5d6730e1'], ['an Apple Music album id', '1440935467']])('adds an album under %s', (_kind, id) => {
        const album = { spotify_album_id: id, artist_name: 'Bring Me the Horizon', album_name: 'Sempiternal' };

        expect(recordUnmapped({}, album, 100)).toEqual({ [id]: { ...album, first_seen: 100, last_checked: 100, attempts: 1, stage: 'musicbrainz' } });
    });

    it('skips an album without a usable id', () => {
        expect(recordUnmapped({}, { ...deathwish, spotify_album_id: 'unknown' })).toEqual({});
        expect(recordUnmapped({}, { artist_name: 'A', album_name: 'B' })).toEqual({});
    });
});

describe('recordAwaitingLidarr', () => {
    it('moves an album to waiting on Lidarr, stamping when MusicBrainz first had it', () => {
        const unmapped = recordUnmapped({}, deathwish, 100);
        expect(unmapped[ID]?.stage).toBe('musicbrainz');

        const waiting = recordAwaitingLidarr(unmapped, deathwish, 200);
        expect(waiting[ID]).toMatchObject({ stage: 'lidarr', found_in_musicbrainz: 200, first_seen: 100, attempts: 2 });

        // A later check keeps the first time MusicBrainz had it
        expect(recordAwaitingLidarr(waiting, deathwish, 300)[ID]).toMatchObject({ found_in_musicbrainz: 200, last_checked: 300 });
    });

    it('counts the wait for Lidarr from when the album came to wait for it', () => {
        const waiting = recordAwaitingLidarr(recordUnmapped({}, deathwish, 100), deathwish, 200);
        expect(recordAwaitingLidarr(waiting, deathwish, 300)[ID]?.waiting_since).toBe(200);

        // Its status was set after it was in MusicBrainz for a while
        const noStatus = recordListing(waiting, deathwish, { stage: 'release_status', releases_without_status: ['rel-1'] }, 400);
        expect(noStatus[ID]).not.toHaveProperty('waiting_since');
        expect(recordAwaitingLidarr(noStatus, deathwish, 500)[ID]).toMatchObject({ found_in_musicbrainz: 200, waiting_since: 500 });
    });

    it('counts the wait for Lidarr to load the album from when that began', () => {
        const loading = recordListing(recordAwaitingLidarr({}, deathwish, 200), deathwish, { stage: 'loading' }, 300);
        expect(recordListing(loading, deathwish, { stage: 'loading' }, 400)[ID]).toMatchObject({ stage: 'loading', waiting_since: 300 });
    });

    it('does not restart the wait of an album listed before it was kept', () => {
        const { waiting_since: _none, ...old } = recordAwaitingLidarr({}, deathwish, 200)[ID]!;
        expect(recordAwaitingLidarr({ [ID]: old }, deathwish, 300)[ID]).not.toHaveProperty('waiting_since');
    });

    it('moves back and drops the stamp should MusicBrainz lose the album', () => {
        const back = recordUnmapped(recordAwaitingLidarr({}, deathwish, 200), deathwish, 300);
        expect(back[ID]?.stage).toBe('musicbrainz');
        expect(back[ID]).not.toHaveProperty('found_in_musicbrainz');
    });

    it('touches only an album already listed', () => {
        expect(touchAwaitingLidarr({}, ID)).toEqual({});
        expect(touchAwaitingLidarr(recordUnmapped({}, deathwish, 100), ID, 200)[ID]?.stage).toBe('lidarr');
    });
});

describe('recordListing', () => {
    const noStatus = { stage: 'release_status', releases_without_status: ['rel-1'] } as const;
    const shared = { stage: 'shared_album', held_release: 'Cola', musicbrainz_release_group_id: 'rg-1' } as const;

    it('keeps the releases to fix and when MusicBrainz first had the album', () => {
        const waiting = recordAwaitingLidarr({}, deathwish, 200);
        const listed = recordListing(waiting, deathwish, noStatus, 300);

        expect(listed[ID]).toMatchObject({ stage: 'release_status', releases_without_status: ['rel-1'], found_in_musicbrainz: 200, attempts: 2 });
    });

    // Once the status is set the album waits on Lidarr like any fresh entry
    it('drops the releases when the album moves on to waiting for Lidarr', () => {
        const listed = recordListing({}, deathwish, noStatus, 100);

        expect(recordAwaitingLidarr(listed, deathwish, 200)[ID]).not.toHaveProperty('releases_without_status');
    });

    it('keeps the release Lidarr holds and its group, and drops them when the album moves on', () => {
        const listed = recordListing({}, deathwish, shared, 100);

        expect(listed[ID]).toMatchObject({ stage: 'shared_album', held_release: 'Cola', musicbrainz_release_group_id: 'rg-1' });
        expect(recordAwaitingLidarr(listed, deathwish, 200)[ID]).not.toHaveProperty('held_release');
    });

    it('touches only an album already listed', () => {
        expect(touchListing({}, ID, noStatus)).toEqual({});
        expect(touchListing(recordUnmapped({}, deathwish, 100), ID, shared, 200)[ID]).toMatchObject({ stage: 'shared_album', held_release: 'Cola' });
    });
});

describe('touchUnmapped', () => {
    it('counts a failed retry on a listed album only', () => {
        const list = recordUnmapped({}, deathwish, 100);
        expect(touchUnmapped(list, ID, 300)[ID]).toMatchObject({ last_checked: 300, attempts: 2 });
        expect(touchUnmapped(list, OTHER, 300)).toBe(list);
    });
});

describe('clearUnmapped', () => {
    it('drops an album once it maps', () => {
        const list = recordUnmapped(recordUnmapped({}, deathwish), { ...deathwish, spotify_album_id: OTHER });
        expect(Object.keys(clearUnmapped(list, ID))).toEqual([OTHER]);
        expect(clearUnmapped(list, undefined)).toBe(list);
    });
});

describe('clearMissingFromMusicBrainz', () => {
    const { [ID]: legacy } = recordUnmapped({}, deathwish, 100);
    const { stage: _stage, ...noStage } = legacy;

    it.each([
        ['missing from MusicBrainz', recordUnmapped({}, deathwish, 100)],
        ['listed before rows had a stage', { [ID]: noStage }]
    ])('drops a row %s', (_label, list) => {
        expect(clearMissingFromMusicBrainz(list, ID)).toEqual({});
    });

    it.each([
        ['waiting for Lidarr', recordAwaitingLidarr({}, deathwish, 100)],
        ['sharing a Lidarr album', recordListing({}, deathwish, { stage: 'shared_album', held_release: 'Cola', musicbrainz_release_group_id: 'rg-1' }, 100)]
    ])('keeps a row %s', (_label, list) => {
        expect(clearMissingFromMusicBrainz(list, ID)).toBe(list);
    });
});

describe('setUnmappedDismissed', () => {
    it('dismisses and restores', () => {
        const list = setUnmappedDismissed(recordUnmapped({}, deathwish), ID, true);
        expect(list[ID]?.dismissed).toBe(true);
        expect(setUnmappedDismissed(list, ID, false)[ID]).not.toHaveProperty('dismissed');
    });
});

// The dismiss endpoint takes any string from the request body
describe('names every object inherits', () => {
    it.each(['constructor', 'toString', '__proto__'])('treats "%s" as not on the list', (name) => {
        const list = recordUnmapped({}, deathwish);

        expect(listedUnmapped(list, name)).toBeUndefined();
        expect(setUnmappedDismissed(list, name, true)).toBe(list);
        expect(touchUnmapped(list, name)).toBe(list);
        expect(touchAwaitingLidarr(list, name)).toBe(list);
        expect(clearUnmapped(list, name)).toBe(list);
    });
});

describe('pruneUnmapped', () => {
    it('keeps only albums still missing', () => {
        const list = recordUnmapped(recordUnmapped({}, deathwish), { ...deathwish, spotify_album_id: OTHER });
        expect(Object.keys(pruneUnmapped(list, [OTHER, undefined]))).toEqual([OTHER]);
        expect(pruneUnmapped(list, [])).toEqual({});
    });

    // updateUnmappedAlbums writes only a new list, so an unchanged one cannot overwrite a dismiss made meanwhile
    it('hands back the same list when every album is still missing', () => {
        const list = recordUnmapped({}, deathwish);
        expect(pruneUnmapped(list, [ID, OTHER])).toBe(list);
        const empty = {};
        expect(pruneUnmapped(empty, [])).toBe(empty);
    });
});

describe('reading and writing', () => {
    let dir: string;
    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'unmapped-'));
    });
    afterEach(() => {
        rmSync(dir, { recursive: true, force: true });
    });

    it('reads a missing or corrupt file as empty', () => {
        const path = join(dir, 'lidarr_unmapped_albums.json');
        expect(readUnmappedAlbums(path)).toEqual({});
        writeFileSync(path, '[1,2');
        expect(readUnmappedAlbums(path)).toEqual({});
        writeFileSync(path, '[]');
        expect(readUnmappedAlbums(path)).toEqual({});
    });

    it('round-trips an update', () => {
        const path = join(dir, 'lidarr_unmapped_albums.json');
        updateUnmappedAlbums(list => recordUnmapped(list, deathwish, 100), path);
        expect(readUnmappedAlbums(path)[ID]).toMatchObject({ attempts: 1 });
    });

    // Another process may have written in between; rewriting what was read would undo that
    it('writes nothing when the change leaves the list as it was', () => {
        const path = join(dir, 'lidarr_unmapped_albums.json');
        updateUnmappedAlbums(list => clearUnmapped(list, ID), path);
        expect(existsSync(path)).toBe(false);
    });
});
