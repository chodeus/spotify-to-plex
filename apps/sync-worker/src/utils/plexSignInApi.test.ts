import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { plexTv, plex } = vi.hoisted(() => ({ plexTv: { get: vi.fn() }, plex: { machine: 'new', takes: ['st-old', 'st-new'] } }));
vi.mock('@spotify-to-plex/http-client/plexTvClient', () => ({ plexTvClient: plexTv }));
// One Plex server: it says which one it is to anyone, and shows its library for the tokens it takes
vi.mock('@spotify-to-plex/http-client/AxiosRequest', async () => {
    const { AxiosError } = await import('axios');

    return { AxiosRequest: { get: async (url: string, token: string) => {
        if (url.endsWith('/identity'))
            return { data: { MediaContainer: { machineIdentifier: plex.machine } } };

        if (!plex.takes.includes(token))
            throw new AxiosError('Request failed with status code 401', 'ERR_BAD_REQUEST', undefined, undefined, { status: 401 } as never);

        return { data: {} };
    } } };
});
vi.mock('@/helpers/errors/generateError', async () => import('../../../web/src/helpers/errors/generateError'));

const { default: settingsHandler } = await import('../../../web/pages/api/settings');
const { default: verifyHandler } = await import('../../../web/pages/api/auth/verify');
const { default: searchHandler } = await import('../../../web/pages/api/plex/search');

const URI = 'http://192.168.1.10:32400';
const server = (id: string, accessToken = `st-${id}`) => ({ product: 'Plex Media Server', name: 'Tower', clientIdentifier: id, accessToken, connections: [{ local: true, uri: URI }] });
let dir: string;
const saved = () => JSON.parse(readFileSync(join(dir, 'plex.json'), 'utf8'));
const save = (settings: object) => writeFileSync(join(dir, 'plex.json'), JSON.stringify(settings));

async function post(handler: unknown, body: object = {}) {
    const answer: { status: number; body?: unknown } = { status: 200 };
    const res = { status: (code: number) => { answer.status = code;

        return res }, json: (data: unknown) => { answer.body = data;

        return res }, setHeader: () => res, end: () => res };
    await (handler as (req: object, res: object) => Promise<void>)({ method: 'POST', url: '/', headers: {}, query: {}, body }, res);

    return answer;
}

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'plex-sign-in-'));
    vi.stubEnv('STORAGE_DIR', dir);
    vi.spyOn(console, 'error').mockImplementation(() => { /* quiet */ });
    Object.assign(plex, { machine: 'new', takes: ['st-old', 'st-new'] });
});
afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    rmSync(dir, { recursive: true, force: true });
});

describe('two servers of the account at one address', () => {
    beforeEach(() => {
        save({ id: 'new', uri: URI, token: 'account', serverToken: 'st-new' });
        writeFileSync(join(dir, 'playlists.json'), '[]');
        plexTv.get.mockResolvedValue({ data: [server('old'), server('new')] });
    });

    it.each([
        ['takes its token too', ['st-old', 'st-new']],
        ['refuses its token', ['st-new']]
    ])('refuses the one that does not answer there, and changes nothing, when the other %s', async (_, takes) => {
        plex.takes = takes;
        await expect(post(settingsHandler, { id: 'old', uri: URI })).resolves.toEqual({ status: 409, body: { error: expect.stringContaining('Another Plex server answers at this address.') } });

        expect(saved()).toMatchObject({ id: 'new', serverToken: 'st-new' });
        expect(readFileSync(join(dir, 'playlists.json'), 'utf8')).toBe('[]');
    });

    it('saves the one that answers', async () => {
        save({ id: '', uri: '', token: 'account' });

        await expect(post(settingsHandler, { id: 'new', uri: URI })).resolves.toEqual({ status: 200, body: { loggedin: true, id: 'new', uri: URI } });
        expect(saved()).toMatchObject({ id: 'new', uri: URI, serverToken: 'st-new' });
    });
});

describe('a sign-in after the old one was revoked', () => {
    const signIn = async (resources: () => Promise<object>) => {
        save({ id: 'new', uri: URI, token: 'revoked', serverToken: 'st-revoked', pin_id: '7', pin_code: 'abc' });
        plexTv.get.mockImplementation(async (url: string) => url.includes('/pins/') ? { data: { authToken: 'account' } } : resources());
        await expect(post(searchHandler, { query: 'x' })).resolves.toMatchObject({ status: 401 });

        await expect(post(verifyHandler)).resolves.toEqual({ status: 200, body: { ok: true } });
    };

    it("renews the saved server's token too, so that Plex answers again", async () => {
        await signIn(async () => ({ data: [server('old'), server('new')] }));

        expect(saved()).toMatchObject({ id: 'new', uri: URI, token: 'account', serverToken: 'st-new' });
        await expect(post(searchHandler, { query: 'x' })).resolves.toMatchObject({ status: 200 });
    });

    it('is kept when plex.tv cannot list the servers', async () => {
        await signIn(async () => { throw new Error('timeout') });

        expect(saved()).toMatchObject({ token: 'account', serverToken: 'st-revoked' });
        expect(console.error).toHaveBeenCalledWith(expect.stringContaining('Signed in, but plex.tv did not list the servers'));
    });

    it('does not ask for the servers before one is picked', async () => {
        save({ id: '', uri: '', token: '', pin_id: '7', pin_code: 'abc' });
        plexTv.get.mockReset().mockResolvedValue({ data: { authToken: 'account' } });
        await expect(post(verifyHandler)).resolves.toMatchObject({ status: 200 });

        expect(plexTv.get).toHaveBeenCalledTimes(1);
        expect(saved()).toMatchObject({ token: 'account' });
    });
});
