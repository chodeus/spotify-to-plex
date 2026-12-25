import { chmodSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const PLAIN = { id: 'server', uri: 'http://plex.test:32400', token: 'account-token', serverToken: 'server-token' };
let dir: string;
const file = () => readFileSync(join(dir, 'plex.json'), 'utf8');
const mode = (name: string) => statSync(join(dir, name)).mode.toString(8);
const save = (name: string, content: unknown) => {
    writeFileSync(join(dir, name), JSON.stringify(content));
    chmodSync(join(dir, name), 0o664);
};

/** The settings functions as a process started with this ENCRYPTION_KEY has them: the key is read once, at the start. */
async function start(encryptionKey: string) {
    vi.stubEnv('ENCRYPTION_KEY', encryptionKey);
    vi.resetModules();
    const [{ getSettings }, { updateSettings }, { secureSavedSecrets }] = await Promise.all([
        import('@spotify-to-plex/plex-config/functions/getSettings'),
        import('@spotify-to-plex/plex-config/functions/updateSettings'),
        import('@spotify-to-plex/plex-config/functions/secureSavedSecrets')
    ]);

    return { getSettings, updateSettings, secureSavedSecrets };
}

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'saved-secrets-'));
    vi.stubEnv('STORAGE_DIR', dir);
    vi.spyOn(console, 'warn').mockReturnValue();
});
afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    rmSync(dir, { recursive: true, force: true });
});

it('saves the Plex tokens encrypted, in a file that only the app can read, and reads them back', async () => {
    const { getSettings, updateSettings } = await start('a'.repeat(64));
    expect(await updateSettings(PLAIN)).toEqual(PLAIN);

    expect(file()).not.toMatch(/account-token|server-token/);
    expect(mode('plex.json')).toBe('100600');
    expect(await getSettings(true)).toEqual(PLAIN);
    expect(await getSettings()).toEqual({ ...PLAIN, token: 'server-token' });
});

it('encrypts the plain tokens of an older version at the start, once', async () => {
    save('plex.json', PLAIN);
    const { getSettings, secureSavedSecrets } = await start('a'.repeat(64));
    expect(await getSettings(true)).toEqual(PLAIN);

    await secureSavedSecrets();
    const sealed = file();
    expect(sealed).not.toMatch(/account-token|server-token/);
    expect(await getSettings(true)).toEqual(PLAIN);
    await secureSavedSecrets();
    expect(file()).toBe(sealed);
    expect(console.warn).not.toHaveBeenCalled();
});

it('lets only the app read the files of an older version, with a key and without', async () => {
    for (const encryptionKey of ['a'.repeat(64), '']) {
        save('plex.json', PLAIN);
        save('spotify.json', []);
        const { secureSavedSecrets } = await start(encryptionKey);
        await secureSavedSecrets();

        expect([mode('plex.json'), mode('spotify.json')]).toEqual(['100600', '100600']);
    }
});

it('reads as signed out in an older version, and takes the sign-in made there', async () => {
    const { getSettings, updateSettings, secureSavedSecrets } = await start('a'.repeat(64));
    await updateSettings(PLAIN);

    // An older version uses serverToken, else token, as they are in the file
    const { token, serverToken, ...rest } = JSON.parse(file());
    expect({ token, serverToken }).toEqual({ token: '' });

    save('plex.json', { ...rest, token: 'signed-in-there' });
    expect(await getSettings()).toMatchObject({ id: 'server', token: 'signed-in-there' });
    await secureSavedSecrets();
    expect(file()).not.toContain('signed-in-there');
    expect(await getSettings()).toMatchObject({ id: 'server', token: 'signed-in-there' });
});

it('is signed out with another or no key, and signed in again once the key is back, also after a sign-in that was not finished', async () => {
    const first = await start('a'.repeat(64));
    await first.updateSettings(PLAIN);

    for (const encryptionKey of ['b'.repeat(64), '']) {
        const { getSettings, updateSettings, secureSavedSecrets } = await start(encryptionKey);
        await secureSavedSecrets();
        await updateSettings({ pin_id: '1', pin_code: 'pin' });

        expect(await getSettings()).toEqual({ id: PLAIN.id, uri: PLAIN.uri, token: '', pin_id: '1', pin_code: 'pin' });
    }

    const again = await start('a'.repeat(64));
    expect(await again.getSettings(true)).toMatchObject(PLAIN);
});

it('takes no text that is not JSON for a secret, as another key can leave', async () => {
    await start('a'.repeat(64));
    const [{ unseal }, { encrypt }] = await Promise.all([
        import('@spotify-to-plex/shared-utils/security/unseal'),
        import('@spotify-to-plex/shared-utils/security/encrypt')
    ]);

    // Encrypted with the same key here: one wrong key in 256 decrypts without an error, to characters like these
    expect(unseal(encrypt('\u0001x\uFFFD'))).toBeUndefined();
});

it('says at the start why a sign-in is not encrypted, or cannot be read', async () => {
    save('plex.json', PLAIN);
    // One character short
    const mistyped = await start('a'.repeat(63));
    await mistyped.secureSavedSecrets();
    expect(vi.mocked(console.warn).mock.calls).toEqual([[expect.stringMatching(/ENCRYPTION_KEY.*64.*plain text/)]]);

    const first = await start('a'.repeat(64));
    await first.secureSavedSecrets();
    vi.mocked(console.warn).mockClear();
    const other = await start('b'.repeat(64));
    await other.secureSavedSecrets();
    expect(vi.mocked(console.warn).mock.calls).toEqual([[expect.stringMatching(/another ENCRYPTION_KEY/)]]);
});

it('works without a key, and makes no file for an app that never signed in', async () => {
    const { getSettings, updateSettings, secureSavedSecrets } = await start('');
    await secureSavedSecrets();
    expect(() => file()).toThrow('ENOENT');

    await updateSettings(PLAIN);
    expect(await getSettings(true)).toEqual(PLAIN);
});
