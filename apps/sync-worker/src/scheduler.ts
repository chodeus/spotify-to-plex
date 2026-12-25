import { schedule } from 'node-cron';
import { getLidarrSettings } from '@spotify-to-plex/plex-config/functions/getLidarrSettings';
import { getSlskdSettings } from '@spotify-to-plex/plex-config/functions/getSlskdSettings';
import { secureSavedSecrets } from '@spotify-to-plex/plex-config/functions/secureSavedSecrets';
import { runScript } from './utils/runScript';

const SYNC_SCHEDULE = '0 2 * * *'; // Every day at 02:00
const LIDARR_SYNC_SCHEDULE = '0 4 * * *'; // Every day at 04:00
const SLSKD_SYNC_SCHEDULE = '0 3 * * *'; // Every day at 03:00
const MQTT_SYNC_SCHEDULE = '0 * * * *'; // Every hour

// One source for this: four copies of the fallback are four chances to differ
const TIMEZONE = process.env.TZ || 'UTC';

console.log('🚀 Sync scheduler started');
console.log(`⏰ Main sync schedule: ${SYNC_SCHEDULE}`);
console.log(`⏰ Lidarr sync schedule: ${LIDARR_SYNC_SCHEDULE}`);
console.log(`⏰ SLSKD sync schedule: ${SLSKD_SYNC_SCHEDULE}`);
console.log(`⏰ MQTT sync schedule: ${MQTT_SYNC_SCHEDULE}`);
console.log(`⏰ Timezone: ${TIMEZONE}`);

// Function to protect the sign-ins saved by an older version
function protectSignIns() {
    secureSavedSecrets().catch((error: unknown) => {
        console.error(`❌ Could not protect the saved sign-ins: ${error instanceof Error ? error.message : String(error)}`);
    });
}

protectSignIns();

// After every exit: a run that ended with an error is told too
function runNotify(script: 'notify' | 'notify:lidarr' | 'notify:slskd') {
    runScript(script).on('error', (error) => {
        console.error(`❌ Failed to start the notification process:`, error);
    });
}

// Function to run the sync command
function runSync() {
    console.log(`\n📅 Starting scheduled sync at ${new Date().toISOString()}`);

    const syncProcess = runScript('sync');

    syncProcess.on('exit', (code) => {
        if (code === 0) {
            console.log(`✅ Sync completed successfully at ${new Date().toISOString()}`);
        } else {
            console.error(`❌ Sync failed with exit code ${code} at ${new Date().toISOString()}`);
        }

        runNotify('notify');
    });

    syncProcess.on('error', (error) => {
        console.error(`❌ Failed to start sync process:`, error);
    });
}

// NEW: Function to run Lidarr sync
async function runLidarrSync() {
    console.log(`\n📀 Checking Lidarr sync settings at ${new Date().toISOString()}`);

    try {
        const settings = await getLidarrSettings();

        if (!settings.enabled) {
            console.log('ℹ️ Lidarr integration is not enabled. Skipping sync.');

            return;
        }

        if (!settings.auto_sync) {
            console.log('ℹ️ Lidarr automatic synchronization is not enabled. Skipping sync.');

            return;
        }

        console.log('✅ Lidarr auto-sync is enabled. Starting sync...');

        const lidarrProcess = runScript('sync:lidarr');

        lidarrProcess.on('exit', (code) => {
            if (code === 0) {
                console.log(`✅ Lidarr sync completed successfully at ${new Date().toISOString()}`);
            } else {
                console.error(`❌ Lidarr sync failed with exit code ${code} at ${new Date().toISOString()}`);
            }

            runNotify('notify:lidarr');
        });

        lidarrProcess.on('error', (error) => {
            console.error(`❌ Failed to start Lidarr sync process:`, error);
        });
    } catch (error) {
        console.error('❌ Error checking Lidarr settings:', error);
    }
}

// Schedule the sync task
const task = schedule(SYNC_SCHEDULE, runSync, {
    timezone: TIMEZONE
});

// NEW: Schedule Lidarr sync task
const lidarrTask = schedule(LIDARR_SYNC_SCHEDULE, () => {
    runLidarrSync();
}, {
    timezone: TIMEZONE
});

// NEW: Function to run SLSKD sync
async function runSlskdSync() {
    console.log(`\n🎵 Checking SLSKD sync settings at ${new Date().toISOString()}`);

    try {
        const settings = await getSlskdSettings();

        if (!settings.enabled) {
            console.log('ℹ️ SLSKD integration is not enabled. Skipping sync.');

            return;
        }

        if (!settings.auto_sync) {
            console.log('ℹ️ SLSKD automatic synchronization is not enabled. Skipping sync.');

            return;
        }

        console.log('✅ SLSKD auto-sync is enabled. Starting sync...');

        const slskdProcess = runScript('sync:slskd');

        slskdProcess.on('exit', (code) => {
            if (code === 0) {
                console.log(`✅ SLSKD sync completed successfully at ${new Date().toISOString()}`);
            } else {
                console.error(`❌ SLSKD sync failed with exit code ${code} at ${new Date().toISOString()}`);
            }

            runNotify('notify:slskd');
        });

        slskdProcess.on('error', (error) => {
            console.error(`❌ Failed to start SLSKD sync process:`, error);
        });
    } catch (error) {
        console.error('❌ Error checking SLSKD settings:', error);
    }
}

// NEW: Function to run MQTT sync
function runMqttSync() {
    console.log(`\n📡 Starting MQTT sync at ${new Date().toISOString()}`);

    const mqttProcess = runScript('mqtt');

    mqttProcess.on('exit', (code) => {
        if (code === 0) {
            console.log(`✅ MQTT sync completed successfully at ${new Date().toISOString()}`);
        } else {
            console.error(`❌ MQTT sync failed with exit code ${code} at ${new Date().toISOString()}`);
        }
    });

    mqttProcess.on('error', (error) => {
        console.error(`❌ Failed to start MQTT sync process:`, error);
    });
}

// NEW: Schedule SLSKD sync task
const slskdTask = schedule(SLSKD_SYNC_SCHEDULE, () => {
    runSlskdSync();
}, {
    timezone: TIMEZONE
});

// NEW: Schedule MQTT sync task
const mqttTask = schedule(MQTT_SYNC_SCHEDULE, runMqttSync, {
    timezone: TIMEZONE
});

// A cron string says nothing without the zone it resolved in, and that has been
// wrong here before - so state the real next fire time at boot
for (const [label, scheduled] of [['Main', task], ['Lidarr', lidarrTask], ['SLSKD', slskdTask], ['MQTT', mqttTask]] as const) {
    const next = scheduled.getNextRun();
    console.log(`⏭️  Next ${label} run: ${next ? next.toLocaleString('en-AU', { timeZone: TIMEZONE }) : 'never'} (${TIMEZONE})`);
}

// Run sync immediately on startup if SYNC_ON_STARTUP env var is set
if (process.env.SYNC_ON_STARTUP === 'true') {
    console.log('🔄 Running initial sync on startup...');
    runSync();
}

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('🛑 Received SIGTERM, stopping scheduler...');
    task.stop();
    lidarrTask.stop();
    slskdTask.stop();
    mqttTask.stop();
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log('🛑 Received SIGINT, stopping scheduler...');
    task.stop();
    lidarrTask.stop();
    slskdTask.stop();
    mqttTask.stop();
    process.exit(0);
});

// Keep the process alive
process.stdin.resume();