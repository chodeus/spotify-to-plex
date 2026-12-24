import assert from 'node:assert/strict';
import { test } from 'node:test';

import { syncProblem } from './syncProblem.ts';

const run = (type, start, status = 'success') => ({ [type]: { type, start, end: start + 1, status } });
const saved = (id, sync = true) => ({ type: 'spotify-playlist', uri: `spotify:playlist:${id}`, id, title: id, image: '', sync });
const log = (id, error) => ({ id, title: id, start: 1, end: 2, error });

test('nothing is said before a first sync, or when all playlists synced', () => {
    assert.equal(syncProblem(null, [], []), undefined);
    assert.equal(syncProblem(run('playlists', 5), [log('a'), log('b')], [saved('a'), saved('b')]), undefined);
});

test('the playlists with an error are counted', () => {
    const both = [saved('a'), saved('b')];
    assert.equal(syncProblem(run('playlists', 5), [log('a', 'gone'), log('b')], both), '1 playlist did not sync');
    assert.equal(syncProblem(run('playlists', 5), [log('a', 'gone'), log('b', 'gone')], both), '2 playlists did not sync');
});

test('a playlist removed or taken off automatic sync since is not counted', () => {
    assert.equal(syncProblem(run('playlists', 5), [log('a', 'gone'), log('b', 'gone')], [saved('b', false)]), undefined);
});

test('a playlist sync that failed as a whole is said even when no playlist has an error', () => {
    assert.equal(syncProblem(run('playlists', 5, 'error'), [], [saved('a')]), 'The last sync failed');
});

test('a sync that stopped at users or albums, before the playlists, is said until the playlists sync again', () => {
    for (const type of ['users', 'albums']) {
        const stopped = run(type, 8, 'error');
        assert.equal(syncProblem(stopped, [], []), 'The last sync failed');
        assert.equal(syncProblem({ ...run('playlists', 5), ...stopped }, [], []), 'The last sync failed');
        assert.equal(syncProblem({ ...run('playlists', 9), ...stopped }, [], []), undefined);
    }
});
