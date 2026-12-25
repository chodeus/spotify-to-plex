import { basename } from 'node:path';
import { readJSON } from './readJSON';

/** The config in a file, or its defaults when there is no file. save writes them to it; a search does not need that, so a failure only warns. */
export async function savedOrDefault<T>(filePath: string, defaults: T, save: () => Promise<unknown>) {
    const saved = await readJSON<T>(filePath);
    if (saved)
        return saved;

    try {
        await save();
    } catch (error) {
        console.warn(`⚠️  Could not save the default ${basename(filePath)}: ${error instanceof Error ? error.message : String(error)}`);
    }

    return defaults;
}
