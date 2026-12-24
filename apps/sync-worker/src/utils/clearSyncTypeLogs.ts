import { SyncType } from "@spotify-to-plex/shared-types/common/sync";
import { getNestedSyncLogs } from "./getNestedSyncLogs";
import { saveNestedSyncLogs } from "./saveNestedSyncLogs";

/** Drops a type's log entries, except those of the ids in keep. */
export function clearSyncTypeLogs(type: SyncType, keep: string[] = []) {
    const logs = getNestedSyncLogs();
    logs[type] = logs[type].filter(log => keep.includes(log.id));
    saveNestedSyncLogs(logs);
}
