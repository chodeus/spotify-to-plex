import type { SyncType } from "@spotify-to-plex/shared-types/common/sync";
import { clearSyncTypeLogs } from "./clearSyncTypeLogs";
import { getSyncTypeLogs } from "./getSyncTypeLogs";
import { saveSyncTypeLogs } from "./saveSyncTypeLogs";

/** Drops a type's last run and its log entries, as if it never ran. */
export function forgetSyncType(type: SyncType) {
    clearSyncTypeLogs(type);
    saveSyncTypeLogs({ ...getSyncTypeLogs(), [type]: undefined });
}
