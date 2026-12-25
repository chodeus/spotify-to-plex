import assert from 'node:assert/strict';
import { test } from 'node:test';
import { importedParts } from './importedParts.ts';

test('names the parts that a file holds', () => {
    assert.equal(importedParts('{"matchFilters":["a"],"textProcessing":{},"searchApproaches":[],"version":"2.0.0"}'), 'Text processing, search approaches and match filters');
    assert.equal(importedParts('{"matchFilters":["a"],"textProcessing":{}}'), 'Text processing and match filters');
    assert.equal(importedParts('{"matchFilters":["a"]}'), 'Match filters');
});

test('finds none in a text without them', () => {
    for (const text of ['', '{', 'null', '5', '[]', '{}', '{"version":"2.0.0"}'])
        assert.ok(!importedParts(text), text);
});
