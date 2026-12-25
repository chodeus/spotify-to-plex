export const algorithm = 'aes-256-cbc';
export const key = Buffer.from(process.env.ENCRYPTION_KEY || "", 'hex');
/** encrypt needs 32 bytes. */
export const canEncrypt = key.length === 32;
