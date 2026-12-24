import assert from 'node:assert/strict';
import { test } from 'node:test';

import { syncProblem } from './syncProblem.ts';

const run = (type, start, status = 'success') => ({ [type]: { type, start, end: start + 1, status } });
const saved = (id, sync = true) => ({ type: 'spotify-playlist', uri: `spotify:playlist:${id}`, id, title: id, image: '', sync });
const log = (id, error) => ({ id, title: id, start: 1, end: 2, error });
const synced = run('playlists', 5);

test('nothing is said before a first sync, or when everything synced', () => {
    assert.equal(syncProblem(null, null, []), undefined);
    assert.equal(syncProblem(synced, { playlists: [log('a')], albums: [log('b')] }, [saved('a'), saved('b')]), undefined);
});

test('the playlists and albums with an error are counted', () => {
    const all = ['a', 'b', 'c'].map(id => saved(id));
    assert.equal(syncProblem(synced, { playlists: [log('a', 'gone'), log('b')] }, all), '1 playlist did not sync');
    assert.equal(syncProblem(synced, { playlists: [log('a', 'gone'), log('b', 'gone')] }, all), '2 playlists did not sync');
    assert.equal(syncProblem(synced, { playlists: [], albums: [log('c', 'gone')] }, all), '1 album did not sync');
    assert.equal(syncProblem(synced, { playlists: [log('a', 'gone'), log('b', 'gone')], albums: [log('c', 'gone')] }, all), '2 playlists and 1 album did not sync');
});

test('an item removed or taken off automatic sync since is not counted', () => {
    assert.equal(syncProblem(synced, { playlists: [log('a', 'gone'), log('b', 'gone')], albums: [log('c', 'gone')] }, [saved('b', false)]), undefined);
});

test('a playlist sync that failed as a whole is said even when no playlist has an error', () => {
    assert.equal(syncProblem(run('playlists', 5, 'error'), null, [saved('a')]), 'Part of the last sync failed');
});

test('another step that failed is said until the playlists sync again', () => {
    for (const type of ['users', 'albums', 'lidarr', 'slskd', 'mqtt']) {
        const failed = run(type, 8, 'error');
        assert.equal(syncProblem(failed, null, []), 'Part of the last sync failed');
        assert.equal(syncProblem({ ...synced, ...failed }, null, []), 'Part of the last sync failed');
        assert.equal(syncProblem({ ...run('playlists', 9), ...failed }, null, []), undefined);
    }
});
