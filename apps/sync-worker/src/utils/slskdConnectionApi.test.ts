import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@/helpers/errors/generateError', () => ({ generateError: vi.fn() }));
const { default: testHandler } = await import('../../../web/pages/api/slskd/test-connection');

afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

it('neither shows nor logs the API key or a password in the address when the test fails', async () => {
    vi.stubEnv('SLSKD_API_KEY', 'slskd-key');
    const logged = vi.spyOn(console, 'error').mockReturnValue();
    const json = vi.fn();
    const res = { status: () => res, json };
    // fetch refuses such an address without a request
    await testHandler({ method: 'POST', url: '/', headers: {}, body: { url: 'http://me:my-password@slskd.test' } } as never, res as never);

    expect(json.mock.calls).toEqual([[{ success: false, message: 'Could not connect to SLSKD at this address' }]]);
    expect(logged.mock.calls).toEqual([['Could not connect to SLSKD at this address']]);
});
