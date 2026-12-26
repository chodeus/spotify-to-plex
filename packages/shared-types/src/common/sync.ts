/* eslint-disable custom/no-export-only-files */
/** What a playlist's or album's last completed sync counted. An older version saved no songs or found. */
export type SyncCounts = {
    /** Set when the source listed only the playlist's first tracks, the only ones the sync works with: how many it listed. */
    first_tracks?: number;
    /** The songs read from its list; one listed twice counts twice. */
    songs?: number;
    /** Those of them that have a song in Plex. */
    found?: number;
};

export type SyncLog = SyncCounts & {
    id: string;
    title: string;
    start: number;
    end?: number;
    error?: string;
};

export type SyncType = 'users' | 'albums' | 'playlists' | 'lidarr' | 'mqtt' | 'slskd';

export type SyncTypeLog = {
    type: SyncType;
    start: number;
    end?: number;
    status: 'running' | 'success' | 'error';
    error?: string;
    progress?: {
        current: number;
        total: number;
    };
};

export type SyncTypeLogCollection = {
    users?: SyncTypeLog;
    albums?: SyncTypeLog;
    playlists?: SyncTypeLog;
    lidarr?: SyncTypeLog;
    mqtt?: SyncTypeLog;
    slskd?: SyncTypeLog;
};

export type SyncLogCollection = {
    users: SyncLog[];
    albums: SyncLog[];
    playlists: SyncLog[];
    lidarr: SyncLog[];
    mqtt: SyncLog[];
    slskd: SyncLog[];
};