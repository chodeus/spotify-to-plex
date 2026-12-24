import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sectionOf } from './navigation.ts';

const label = pathname => sectionOf(pathname).label;

test('a section page and the pages under it belong to that section', () => {
    assert.equal(label('/sources'), 'Sources');
    assert.equal(label('/sync'), 'Sync');
    assert.equal(label('/sync/logs'), 'Sync');
    assert.equal(label('/settings/matching/test'), 'Settings');
});

test('the start page and a playlist page belong to Playlists', () => {
    assert.equal(label('/'), 'Playlists');
    assert.equal(label('/import/[id]'), 'Playlists');
});

test('an address that only starts with the same letters is not in the section', () => {
    assert.equal(label('/synced'), 'Playlists');
});
