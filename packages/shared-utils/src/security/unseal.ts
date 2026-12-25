import { decrypt } from './decrypt';

/** The value that seal was given; undefined when ENCRYPTION_KEY is not the one it was encrypted with. */
export function unseal(sealed: string): unknown {
    try {
        return JSON.parse(decrypt(sealed));
    } catch {
        return undefined;
    }
}
