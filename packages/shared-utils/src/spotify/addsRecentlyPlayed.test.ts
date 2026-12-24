import { expect, it } from 'vitest';
import { addsRecentlyPlayed } from './addsRecentlyPlayed';

it.each([
    [{ sync: true, recentContext: true }, true],
    [{ sync: true, recentContext: false }, false],
    [{ sync: true }, false],
    [{ sync: false, recentContext: true }, false],
    [{}, false]
])('an account saved with %j adds what it played: %s', (saved, adds) => {
    expect(addsRecentlyPlayed({ id: 'u1', name: 'Dean', ...saved })).toBe(adds);
});
