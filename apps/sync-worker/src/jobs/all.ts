import { getLidarrSettings } from "@spotify-to-plex/plex-config/functions/getLidarrSettings";
import { getSlskdSettings } from "@spotify-to-plex/plex-config/functions/getSlskdSettings";
import { runExclusive } from "@spotify-to-plex/shared-utils/utils/syncLock";
import { syncAlbums } from "./albums";
import { syncLidarr } from "./lidarr";
import { syncMQTT } from "./mqtt";
import { syncPlaylists } from "./playlists";
import { syncSlskd } from "./slskd";
import { syncUsers } from "./users";

/** Runs the syncs in turn under one "all" lock; one that throws stops the rest */
export async function syncAll() {
    return runExclusive('all', async () => {
        await syncUsers();
        // A sync started by hand is not held back by an album's or playlist's interval
        await syncAlbums(true);
        await syncPlaylists(true);
        // Like the daily run: with its automatic sync off, an integration downloads only when started by itself
        const lidarr = await getLidarrSettings();
        if (lidarr.auto_sync)
            await syncLidarr();

        await syncMQTT();

        const slskd = await getSlskdSettings();
        if (slskd.auto_sync)
            await syncSlskd();

        return true;
    });
}
