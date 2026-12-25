import { chmodSync } from "node:fs";
import { join } from "node:path";
import { getStorageDir } from "./getStorageDir";
import { SECRET_FILES, SECRET_MODE } from "./secretFiles";

/** Takes away the read rights that an older version gave other users. */
export function protectSecretFiles() {
    for (const name of SECRET_FILES) {
        try {
            chmodSync(join(getStorageDir(), name), SECRET_MODE);
        } catch (error) {
            if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT'))
                console.warn(`⚠️  Other users of the server may be able to read ${name}: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
}
