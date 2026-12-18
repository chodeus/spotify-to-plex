import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { musicBrainzGet } from './utils/musicBrainzGet';
import { getMusicBrainzIdsByTextSearch } from './getMusicBrainzIdsByTextSearch';

vi.mock('./utils/musicBrainzGet', () => ({ musicBrainzGet: vi.fn() }));

const getMock = musicBrainzGet as unknown as Mock;

// MusicBrainz's answers of 2026-12-18 (UTC), keyed by entity and query, cut to the fields the search reads
const answers: Record<string, unknown> = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures/musicBrainzTextSearch.json'), 'utf8'));

const searchOf = (url: string) => {
    const { pathname, searchParams } = new URL(url);

    return `${pathname.split('/')[3]} ${searchParams.get('query')}`;
};
const asked = () => getMock.mock.calls.map(([url]) => searchOf(url as string));

const COLA_GROUP = 'release-group artist:"CAMELPHAT" AND releasegroup:"Cola \\(Robin Schulz Remix\\)"';
const COLA_GROUP_LOOSE = 'release-group CAMELPHAT Cola (Robin Schulz Remix)';
const COLA_RELEASE = 'release artist:"CAMELPHAT" AND release:"Cola \\(Robin Schulz Remix\\)"';

describe('getMusicBrainzIdsByTextSearch', () => {
    beforeEach(() => {
        getMock.mockReset();
        getMock.mockImplementation(async (url: string) => {
            const search = searchOf(url);
            if (!Object.hasOwn(answers, search))
                throw new Error(`No answer recorded for ${search}`);

            return { data: answers[search] };
        });
    });

    it("finds a remix single filed as a release in the original single's group, and keeps that release", async () => {
        expect(await getMusicBrainzIdsByTextSearch('CAMELPHAT', 'Cola (Robin Schulz Remix)')).toEqual({
            status: 'found',
            releaseGroupId: '052bc99d-9c66-4942-a40a-d1ce4e66ddd7',
            artistId: '61314ff2-7b52-4296-a0b8-af61dc08bdd1',
            releaseId: '50a3a428-4ceb-42e3-876f-e13dae0a5ec5'
        });
        expect(asked()).toEqual([COLA_GROUP, COLA_GROUP_LOOSE, COLA_RELEASE]);
    });

    // MusicBrainz credits "Axwell Λ Ingrosso", which the fielded artist phrase does not reach
    it('finds the release through the loose query when the fielded one misses', async () => {
        expect(await getMusicBrainzIdsByTextSearch('Axwell /\\ Ingrosso', 'Dream Bigger (Instrumental)')).toEqual({
            status: 'found',
            releaseGroupId: '3e4a194e-076b-4c94-883e-d4f25e80d66a',
            artistId: '00323ee1-05b6-4cf6-98c4-94f0701645d3',
            releaseId: '2ee3fc30-0e68-4425-9ff2-53973ecfa982'
        });
        expect(asked()).toEqual([
            'release-group artist:"Axwell /\\\\ Ingrosso" AND releasegroup:"Dream Bigger \\(Instrumental\\)"',
            'release-group Axwell /\\ Ingrosso Dream Bigger (Instrumental)',
            'release artist:"Axwell /\\\\ Ingrosso" AND release:"Dream Bigger \\(Instrumental\\)"',
            'release Axwell /\\ Ingrosso Dream Bigger (Instrumental)'
        ]);
    });

    it('asks for no release once a release group matched', async () => {
        const found = await getMusicBrainzIdsByTextSearch('KETTAMA', 'Yosemite');

        expect(found).toMatchObject({ status: 'found', releaseGroupId: '663669aa-731a-4659-a4c8-6a4d295bb54e', artistId: 'e457531c-4add-45f0-9998-f65ec53a305c' });
        expect(found).not.toHaveProperty('releaseId', expect.anything());
        expect(asked()).toEqual(['release-group artist:"KETTAMA" AND releasegroup:"Yosemite"']);
    });

    // The releases found are Kx5's "Escape (John Summit remix)" and deadmau5's "I Remember (John Summit remix)"
    it('takes no release with the right title by another artist, or by the artist under another title', async () => {
        expect(await getMusicBrainzIdsByTextSearch('deadmau5', 'Escape (John Summit Remix)')).toEqual({ status: 'not-found' });
        expect(asked()).toEqual([
            'release-group artist:"deadmau5" AND releasegroup:"Escape \\(John Summit Remix\\)"',
            'release-group deadmau5 Escape (John Summit Remix)',
            'release artist:"deadmau5" AND release:"Escape \\(John Summit Remix\\)"',
            'release deadmau5 Escape (John Summit Remix)'
        ]);
    });

    // The group searches answer empty here, so only the release's own group can say "Live"
    it("judges a live album by its release's group type", async () => {
        const recorded = getMock.getMockImplementation();
        getMock.mockImplementation(async (url: string) => {
            if (searchOf(url).startsWith('release-group '))
                return { data: { created: '2026-12-18T21:49:30.814Z', count: 0, offset: 0, 'release-groups': [] } };

            return recorded?.(url);
        });

        expect(await getMusicBrainzIdsByTextSearch('Nirvana', 'MTV Unplugged in New York (Live)')).toEqual({
            status: 'found',
            releaseGroupId: 'fb3770f6-83fb-32b7-85c4-1f522a92287e',
            artistId: '5b11f4ce-a62d-471e-81fc-a69a8278c7da',
            releaseId: 'b527f0f7-7735-3c77-add1-09a9e4a20abb'
        });
    });

    it('answers unavailable, not not-found, when the release search fails', async () => {
        const recorded = getMock.getMockImplementation();
        getMock.mockImplementation(async (url: string) => {
            if (searchOf(url) === COLA_RELEASE)
                throw Object.assign(new Error('Request failed with status code 503'), { response: { status: 503 } });

            return recorded?.(url);
        });

        expect(await getMusicBrainzIdsByTextSearch('CAMELPHAT', 'Cola (Robin Schulz Remix)')).toEqual({ status: 'unavailable' });
        expect(asked()).toEqual([COLA_GROUP, COLA_GROUP_LOOSE, COLA_RELEASE]);
    });
});
