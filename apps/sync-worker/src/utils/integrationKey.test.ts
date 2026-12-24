import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@/helpers/errors/generateError', async () => import('../../../web/src/helpers/errors/generateError'));

const answer = async (name: 'lidarr' | 'slskd' | 'tidal') => {
    const { default: handler } = await import(`../../../web/pages/api/${name}/valid.ts`);
    const json = vi.fn();
    await handler({ method: 'GET', url: `/api/${name}/valid` }, { json });

    return json.mock.calls[0]?.[0];
};

afterEach(() => vi.unstubAllEnvs());

it.each(['lidarr', 'slskd'] as const)('the %s key is found only when it holds something', async name => {
    const variable = `${name.toUpperCase()}_API_KEY`;
    vi.stubEnv(variable, 'abc');
    expect(await answer(name)).toEqual({ ok: true });

    // What a container template passes for a field left empty
    for (const empty of ['', ' ', undefined]) {
        vi.stubEnv(variable, empty);
        expect(await answer(name)).toEqual({ ok: false });
    }
});

it('the Tidal credentials are found only when both hold something', async () => {
    vi.stubEnv('TIDAL_API_CLIENT_ID', 'abc');
    vi.stubEnv('TIDAL_API_CLIENT_SECRET', 'def');
    expect(await answer('tidal')).toEqual({ ok: true });

    for (const variable of ['TIDAL_API_CLIENT_ID', 'TIDAL_API_CLIENT_SECRET']) {
        vi.stubEnv('TIDAL_API_CLIENT_ID', 'abc');
        vi.stubEnv('TIDAL_API_CLIENT_SECRET', 'def');
        vi.stubEnv(variable, '');
        expect(await answer('tidal')).toEqual({ ok: false });
    }
});
