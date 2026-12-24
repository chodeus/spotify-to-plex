import { SyncLog, SyncType } from "@spotify-to-plex/shared-types/common/sync";
import { getNestedSyncLogs } from "./getNestedSyncLogs";
import { saveNestedSyncLogs } from "./saveNestedSyncLogs";

export function getNestedSyncLogsForType(syncType: SyncType) {
    const logs = getNestedSyncLogs()[syncType];
    // Read again for each save: another job may have written its own entries since
    const save = () => saveNestedSyncLogs({ ...getNestedSyncLogs(), [syncType]: logs });

    const putLog = (id: string, title: string): SyncLog => {
        let itemLog = logs.find(log => log.id === id);

        if (itemLog) {
            // Restart log
            itemLog.title = title;
            itemLog.start = Date.now();
            itemLog.end = undefined;
            itemLog.error = undefined;
            itemLog.first_tracks = undefined;
        } else {
            itemLog = { id, title, start: Date.now() };
            logs.push(itemLog);
        }

        save();

        return itemLog;
    };

    const logError = (item: SyncLog, error: string) => {
        item.error = error;
        item.end = Date.now();
        save();
    };

    const logComplete = (item: SyncLog) => {
        item.error = undefined;
        item.end = Date.now();
        save();
    };

    return { putLog, logError, logComplete };
}
