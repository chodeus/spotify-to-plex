import type { SyncType } from '@spotify-to-plex/shared-types/common/sync';
import { isSyncRunning } from '@spotify-to-plex/shared-utils/utils/syncLock';
import { STEP_NAMES } from '@spotify-to-plex/shared-utils/sync/syncProblem';

/** The parts of the sync that run now, by their locks: the log of a killed run says "running" for good. Ask before a log is read, for the result of a run that ends in between. */
export function runningParts() {
    return (Object.keys(STEP_NAMES) as SyncType[]).filter(type => isSyncRunning(type));
}
