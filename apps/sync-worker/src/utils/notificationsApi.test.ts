import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import axios, { AxiosError, type AxiosResponse } from 'axios';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('@/helpers/errors/generateError', async () => import('../../../web/src/helpers/errors/generateError'));

// Read once, when the first import needs it
vi.hoisted(() => { process.env.ENCRYPTION_KEY = 'a'.repeat(64) });

const WEBHOOK = 'https://discord.com/api/webhooks/1/secret';
const OK = { status: 200, body: { ok: true } };
const state = (name: string) => ({ status: 200, body: { state: name } });
let dir: string;
let post: ReturnType<typeof vi.spyOn<typeof axios, 'post'>>;
let get: ReturnType<typeof vi.spyOn<typeof axios, 'get'>>;

async function call(method: string, body: object = {}) {
    const { default: handler } = await import('../../../web/pages/api/notifications');
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
    await handler({ method, url: '/api/notifications', headers: {}, query: {}, body } as never, res as never);

    return { status: res.status.mock.calls[0]?.[0] ?? 200, body: res.json.mock.calls[0]?.[0] };
}

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'notifications-api-'));
    vi.stubEnv('STORAGE_DIR', dir);
    post = vi.spyOn(axios, 'post').mockResolvedValue({});
    get = vi.spyOn(axios, 'get').mockResolvedValue({});
});
afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.resetModules();
    rmSync(dir, { recursive: true, force: true });
});

it('saves the address, never gives it back, tests the saved one, and turns off', async () => {
    expect(await call('GET')).toEqual(state('none'));
    expect(await call('PUT', { webhook: WEBHOOK })).toEqual(OK);
    expect(readFileSync(join(dir, 'notifications.json'), 'utf8')).not.toMatch(/discord\.com|secret/);
    expect(await call('GET')).toEqual(state('saved'));

    expect(await call('POST', { webhook: '' })).toEqual(OK);
    expect(post.mock.calls.map(([address]) => address)).toEqual([WEBHOOK]);

    expect(await call('DELETE')).toEqual(OK);
    expect(await call('GET')).toEqual(state('none'));
});

it('neither saves nor posts to an address that is not Discord\'s', async () => {
    const refused = { status: 400, body: { error: expect.stringContaining('not the address of a Discord webhook') } };
    expect(await call('PUT', { webhook: 'http://10.0.0.1/api/webhooks/1/a' })).toEqual(refused);
    expect(await call('POST', { webhook: 'http://10.0.0.1/api/webhooks/1/a' })).toEqual(refused);
    expect(await call('POST')).toEqual(refused);
    expect(post).not.toHaveBeenCalled();
    expect(await call('GET')).toEqual(state('none'));
});

it('says why a test did not arrive', async () => {
    post.mockRejectedValue(new Error('down'));

    expect(await call('POST', { webhook: WEBHOOK })).toEqual({ status: 400, body: { error: 'Discord could not be reached.' } });
});

it('does not save the address as plain text, and says when the saved one needs another key', async () => {
    await call('PUT', { webhook: WEBHOOK });
    vi.resetModules();
    vi.stubEnv('ENCRYPTION_KEY', 'b'.repeat(64));
    expect(await call('GET')).toEqual(state('unreadable'));
    expect(await call('DELETE')).toEqual(OK);

    vi.resetModules();
    vi.stubEnv('ENCRYPTION_KEY', '');
    expect(await call('PUT', { webhook: WEBHOOK })).toEqual({ status: 409, body: { error: expect.stringContaining('valid ENCRYPTION_KEY') } });
    expect(await call('GET')).toEqual(state('none'));
});

it('says that Discord does not know the saved address, not when Discord is only out of reach', async () => {
    await call('PUT', { webhook: WEBHOOK });
    get.mockRejectedValueOnce(new AxiosError('x', 'ERR_BAD_REQUEST', undefined, undefined, { status: 404 } as AxiosResponse));
    expect(await call('GET')).toEqual(state('deleted'));

    get.mockRejectedValueOnce(new AxiosError('x', 'ECONNREFUSED'));
    expect(await call('GET')).toEqual(state('saved'));
    expect(get.mock.calls.map(([address]) => address)).toEqual([WEBHOOK, WEBHOOK]);
});
