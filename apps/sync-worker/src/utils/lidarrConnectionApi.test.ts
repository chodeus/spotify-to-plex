import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/helpers/errors/generateError', async () => import('../../../web/src/helpers/errors/generateError'));

const { default: testHandler } = await import('../../../web/pages/api/lidarr/test-connection');
const { default: profilesHandler } = await import('../../../web/pages/api/lidarr/profiles');

let server: Server;
let pages: Record<string, unknown>;
const NOT_LIDARR = 'Something other than Lidarr answers at this address';

async function ask(handler: unknown) {
    let body: unknown;
    const res = { status: () => res, json: (data: unknown) => { body = data;

        return res } };
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await (handler as (req: object, res: object) => Promise<void>)({ method: 'POST', url: '/', body: { url } }, res);

    return body;
}

describe('the address on the Lidarr settings page', () => {
    beforeEach(async () => {
        vi.stubEnv('LIDARR_API_KEY', 'key');
        // An app without the path answers with its own page
        server = createServer(({ url = '' }, res) => {
            const page = pages[url];
            res.writeHead(200, { 'Content-Type': page ? 'application/json' : 'text/html' });
            res.end(page ? JSON.stringify(page) : '<!DOCTYPE html><title>Sign in</title>');
        });
        await new Promise<void>(resolve => { server.listen(0, '127.0.0.1', resolve) });
    });

    afterEach(() => {
        vi.unstubAllEnvs();
        server.close();
    });

    it('passes the test and gives its profiles where Lidarr answers', async () => {
        pages = {
            '/api/v1/system/status': { appName: 'Lidarr', version: '2.9.6.4552' },
            '/api/v1/qualityprofile': [{ id: 1, name: 'Lossless', upgradeAllowed: true }],
            '/api/v1/metadataprofile': [{ id: 2, name: 'Standard' }]
        };

        await expect(ask(testHandler)).resolves.toEqual({ success: true, message: 'Connected successfully to Lidarr v2.9.6.4552' });
        await expect(ask(profilesHandler)).resolves.toEqual({ qualityProfiles: [{ id: 1, name: 'Lossless' }], metadataProfiles: [{ id: 2, name: 'Standard' }] });
    });

    it('does not pass for the page of another app, and says so for the profiles too', async () => {
        pages = {};

        await expect(ask(testHandler)).resolves.toEqual({ success: false, message: NOT_LIDARR });
        await expect(ask(profilesHandler)).resolves.toEqual({ error: NOT_LIDARR });
    });
});
