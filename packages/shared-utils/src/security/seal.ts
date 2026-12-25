import { encrypt } from './encrypt';

/** The value as encrypted text. As JSON: what another key makes of the text is then no value, where a bare token could be anything. */
export function seal(value: unknown) {
    return encrypt(JSON.stringify(value));
}
