---
title: Synchronization
nav_order: 6
---

# Synchronization

You can use Playlists to Plex to automatically synchronize your playlists with Plex. Enable automatic syncing for your playlists and set the interval in days.

![Sync Playlist](assets/images/sync_playlist.jpg)

{: .warning }
Synchronization can take a very long time (60+ minutes) depending on your setup. Keep this in mind when using it.

---

## How It Works

The application includes a built-in automatic synchronization scheduler with multiple jobs:

| Job | Schedule | Description |
|-----|----------|-------------|
| Main sync | Daily at 02:00 | Syncs playlists, albums, and user content |
| SLSKD sync | Daily at 03:00 | Downloads missing tracks via Soulseek |
| Lidarr sync | Daily at 04:00 | Sends missing albums to Lidarr |
| MQTT publish | Every hour | Publishes categorized items to Home Assistant |

{: .note }
All times are based on your configured timezone (`TZ` environment variable) or UTC if not set.

1. On the **Playlists** page, open a playlist's **…** menu and click **Settings**. To change more than one, click **Select several** first
2. Tick **Keep it in sync** and set the number of days
3. The scheduler checks daily and syncs when the interval has passed

For example, if you set a playlist to sync every 7 days, the scheduler checks daily but only syncs that specific playlist once a week.

---

## What Happens During Synchronization

During synchronization, the app performs the same steps you would do manually:

1. Open the playlist
2. Try to match all tracks with Plex
3. Log any missing tracks
4. Update its playlist in Plex (or create one)

{: .important }
The sync uses the songs you picked or matched by hand on the playlist's page. For every other song it takes the best match.

You can move a playlist to another source: remove it on the **Playlists** page and add its new link. When both have the same name and go to the same [Plex user](spotify/users#plex-home-user), the sync carries on in the Plex playlist or collection it made before. To keep that one as it is, rename it in Plex first. A playlist you made in Plex yourself is never changed: one with the same name is made beside it.

---

## Sources

Paste the link of a playlist or album in the box on the **Playlists** page. **Keep it in sync, every 2 days** is ticked; untick it to add an item without automatic sync.

- **Spotify**: a playlist's or album's URL (`https://open.spotify.com/playlist/...`) or URI (`spotify:playlist:...`). This needs the [Spotify API credentials](spotify/).
- **ListenBrainz**: a playlist's URL (`https://listenbrainz.org/playlist/...`). The playlist must be public. It needs no Spotify credentials.
- **Apple Music**: a playlist's URL with its storefront and its id (`https://music.apple.com/us/playlist/todays-hits/pl.f4d106fed2bd41149aaacabb233eb5eb`). The playlist must be public. It needs no Apple account and no Spotify credentials. An album, a song or a playlist in your own library (`music.apple.com/library/...`) cannot be added.

{: .note }
A `spotify.link` short link is not read. Open it and paste the address it leads to.

{: .note }
An Apple Music playlist is read from its public page, which lists only a playlist's first tracks: 300 at present. From a longer playlist, only those sync, and the app says so when you add it. If songs are added at the top of a longer playlist, the last ones leave the Plex playlist.

Once added, a ListenBrainz or Apple Music playlist is matched and synced like any other playlist. Its missing tracks are not listed in `missing_tracks_spotify.txt`, which holds Spotify links only.

---

## Configuration

The synchronization scheduler is automatically enabled when you start the container. No additional setup is required.

---

## Manual Synchronization

Click **Sync now** at the top of any page to run the syncs above now, one after another, whatever each playlist's interval. Lidarr and SLSKD take part only when their automatic synchronization is on. The **Sync** page shows how each of them last went, and can run just one. Each playlist and album on automatic sync also shows how many of its songs the last sync found in Plex. After an update from a version without these counts, they appear with the next sync.

From a script, send a POST request to one of these API endpoints:

| Endpoint | Description |
|----------|-------------|
| `/api/sync/playlists` | Sync all enabled playlists |
| `/api/sync/albums` | Sync all enabled albums |
| `/api/sync/users` | Sync user-specific content |
| `/api/sync/lidarr` | Sync missing albums to Lidarr |
| `/api/sync/slskd` | Search and download missing tracks via SLSKD |
| `/api/sync/mqtt` | Publish categorized items to MQTT |

Example:
```
curl -X POST http://[IP-ADDRESS]:9030/api/sync/playlists
```

---

## Logs

**Sync → All logs** has a tab for each part of the sync:

- When it last ran, how long it took, and why it failed
- The result of each playlist, album and Spotify account
- The result of up to 100 albums for Lidarr and 100 songs for SLSKD, errors first
- The lists of missing music, ready to copy

To hear about a problem without opening the app, set up [Discord notifications](integrations/discord).

---

## Syncing Albums

Album synchronization is included in the automatic scheduler.

The syncing service for albums creates these files in your storage folder:
- `missing_albums_spotify.txt`
- `missing_albums_tidal.txt`

{: .note }
Album sync does not create or update any Plex playlists - it only generates the missing albums list.

---

## Missing Songs Files

The automatic scheduler updates missing songs in two text files:

- `missing_tracks_spotify.txt`
- `missing_tracks_tidal.txt`

These files are saved in your storage folder and contain links to songs that couldn't be matched. Use them to:

- Manually find and download missing tracks
- Import into other tools
- Track what's missing from your library

---

## Creating Plex Playlists

With any imported playlist you have the option to create a playlist or update an existing one.

{: .important }
Both options completely rebuild the playlist, so any manual changes you made will be removed.

### Changing the Playlist Name

To modify the name of the playlist, click on the pen icon behind the playlist title and rename it.
