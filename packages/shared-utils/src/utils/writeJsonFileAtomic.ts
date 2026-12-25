import { basename } from "node:path";
import { SECRET_FILES, SECRET_MODE } from "./secretFiles";
import { writeFileAtomic } from "./writeFileAtomic";

/** Replaces the file whole with the data as JSON, so a crash mid-write leaves the previous copy instead of a torn one. */
export function writeJsonFileAtomic(path: string, data: unknown, space: number = 4) {
    writeFileAtomic(path, JSON.stringify(data, undefined, space), SECRET_FILES.includes(basename(path)) ? SECRET_MODE : undefined);
}
