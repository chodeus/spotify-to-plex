---
title: SLSKD
parent: Integrations
nav_order: 2
---

# SLSKD Integration

SLSKD integration allows you to automatically download missing tracks using the Soulseek peer-to-peer network.

{: .warning }
This integration downloads single songs, not albums. If Lidarr downloads from the same slskd instance through a plugin whose download client picks up every download in slskd, not only the ones Lidarr starts, Lidarr also picks up these songs and tries to import each one as an album, and most fail to match. In that setup, turn off **Send missing songs to SLSKD**, as its manual search downloads through slskd too, and let the [Lidarr integration](lidarr#downloading-from-soulseek-through-a-lidarr-plugin) fetch whole albums instead. If the plugin has a setting for this, such as an advanced checkbox named **Inclusive**, you can turn the setting off instead, so Lidarr only tracks the downloads it starts.

---

## Prerequisites

1. A running [SLSKD](https://github.com/slskd/slskd) instance
2. SLSKD API Key for authentication

---

## Setup in SLSKD

### Generate API Key

```bash
openssl rand -base64 48
```

### Configure SLSKD

Add the API key to your SLSKD configuration (`slskd.yml`):

```yaml
web:
  authentication:
    api_keys:
      spotify_to_plex:
        key: "YOUR_GENERATED_API_KEY"
        role: readwrite
        cidr: "0.0.0.0/0"
```

{: .warning }
For better security, restrict the `cidr` field to your specific network range (e.g., `192.168.1.0/24`) instead of allowing all IPs.

---

## Setup in Playlists to Plex

### Step 1: Add Environment Variable

**Docker:**
```sh
-e SLSKD_API_KEY=YOUR_GENERATED_API_KEY
```

**Docker Compose / Portainer:**
```yaml
environment:
    - SLSKD_API_KEY=YOUR_GENERATED_API_KEY
```

### Step 2: Configure in App

Go to **Settings → SLSKD** and fill in:

| Setting | Description |
|---------|-------------|
| Send missing songs to SLSKD | Turns the integration on |
| SLSKD address | Where your SLSKD is (e.g., `http://192.168.1.100:5030`) |
| File types, best first | File types to download, in order of preference. With none listed, every type is accepted |
| Download attempts | How many files to try for one song before giving up |
| Search time (seconds) | How long a search collects results |
| Most results | Results kept per search approach |
| Run with the nightly sync | Searches and downloads missing songs each night, and with **Sync now** |

---

## Usage

### Manual Search

On a playlist's page, click **View missing songs**. Then:

- **Send to SLSKD** next to a song searches for it and downloads the best file
- **Send this page to SLSKD** (**Send all to SLSKD** when they fit on one page) does the same for each song on the page, one after the other. Keep the window open: closing it stops the songs that are still to come

### How a file is picked

Results are matched with the same [match filter](../matching) as Plex. Each file's length is passed along, so the filter's duration rows apply to SLSKD results too. Files are tried in your extension order, then by how well they match. Among copies of the same recording, the peer likely to deliver soonest goes first: a free upload slot and a short queue, then upload speed.

### Automatic Sync

Turn on **Run with the nightly sync** to search and download missing songs during the daily sync.

---

## Performance Note

{: .important }
Real-time P2P searches take longer than other lookups. It takes approximately **40 seconds per song** to find a version to download.

This is due to the nature of the Soulseek network, where search requests must be distributed across peers.
