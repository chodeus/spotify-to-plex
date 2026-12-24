import assert from 'node:assert/strict';
import { test } from 'node:test';

import { changedSettings, intervalProblem, sharedSettings, typed } from './itemSettings.ts';

const item = (rest = {}) => ({ type: 'spotify-playlist', uri: 'spotify:playlist:a', id: 'a', title: 'a', image: '', ...rest });

test('one item gives its own settings, with the defaults of what it leaves out', () => {
    assert.deepEqual(sharedSettings([item()]), { label: '', sync: false, sync_interval: '2', plex_target: 'playlist' });
    assert.deepEqual(sharedSettings([item({ label: 'Gym', sync: true, sync_interval: '7', plex_target: 'both' })]), { label: 'Gym', sync: true, sync_interval: '7', plex_target: 'both' });
});

test('a synced item without an interval shows the day it is really synced at', () => {
    assert.equal(sharedSettings([item({ sync: true })]).sync_interval, '1');
});

test('what the items do not share is left open', () => {
    const shared = sharedSettings([item({ label: 'Gym', sync: true, sync_interval: '2' }), item({ label: 'Gym', sync: false, sync_interval: '7' })]);
    assert.deepEqual(shared, { label: 'Gym', sync: undefined, sync_interval: undefined, plex_target: 'playlist' });
});

test('only what was changed is saved, an emptied group too', () => {
    const before = sharedSettings([item({ label: 'Gym', sync: true, sync_interval: '2' }), item({ label: 'Run' })]);
    assert.deepEqual(changedSettings(before, before), {});
    assert.deepEqual(changedSettings(before, { ...before, label: '', sync: false }), { label: '', sync: false });
});

test('a field emptied again leaves each item its own, and an emptied shared one is cleared', () => {
    const before = sharedSettings([item({ label: 'Gym', sync: true, sync_interval: '2' }), item({ label: 'Run', sync: true, sync_interval: '7' })]);
    assert.deepEqual(changedSettings(before, { ...before, label: typed(before.label, ''), sync_interval: typed(before.sync_interval, '') }), {});
    assert.equal(typed(before.label, 'Jazz'), 'Jazz');
    assert.equal(typed('Gym', ''), '');
});

test('with sync turned off, the hidden days and target are not saved', () => {
    const before = sharedSettings([item({ sync: true, sync_interval: '2' })]);
    assert.deepEqual(changedSettings(before, { ...before, sync: false, sync_interval: '', plex_target: 'both' }), { sync: false });
});

test('an interval is a whole number of days', () => {
    for (const days of [undefined, '0', '14'])
        assert.equal(intervalProblem(days), undefined);

    for (const days of ['', '-1', '1.5', 'two'])
        assert.equal(intervalProblem(days), 'Enter a whole number of days, 0 or more');
});
