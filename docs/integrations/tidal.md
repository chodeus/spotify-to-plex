---
title: Tidal
parent: Integrations
nav_order: 3
---

# Tidal Integration

With Tidal credentials configured, you can match missing songs with Tidal to find alternatives or verify track availability.

---

## Prerequisites

Register at the [Tidal Developer Portal](https://developer.tidal.com/) to get your credentials.

{: .note }
Only client credentials (Client ID and Secret) are needed - no OAuth flow required.

---

## Configuration

Add the environment variables to your Docker configuration:

**Docker:**
```sh
-e TIDAL_API_CLIENT_ID=YOUR_TIDAL_CLIENT_ID
-e TIDAL_API_CLIENT_SECRET=YOUR_TIDAL_CLIENT_SECRET
-e TIDAL_API_COUNTRY_CODE=YOUR_TWO_LETTER_COUNTRY_CODE
```

**Docker Compose / Portainer:**
```yaml
environment:
    - TIDAL_API_CLIENT_ID=YOUR_TIDAL_CLIENT_ID
    - TIDAL_API_CLIENT_SECRET=YOUR_TIDAL_CLIENT_SECRET
    - TIDAL_API_COUNTRY_CODE=YOUR_TWO_LETTER_COUNTRY_CODE
```

### Your country

Set `TIDAL_API_COUNTRY_CODE` to the two letters of your own country, such as `US` or `AU`. Tidal does not have the same songs in every country, so a link found for another one may not play in yours. Tidal has no worldwide setting: when you leave this one out, it picks a country itself, with about the same songs as `US`.

When you set or change it, the links that were saved before are looked up again.

---

## How a song is found

1. **By its ISRC**, the code that names one recording. Songs in Spotify playlists have one, except in the playlists that Spotify makes itself. This finds the right version even when Tidal writes the title in another way
2. **By artist and title**, with your match filters, when there is no ISRC, or when Tidal does not have it at the same length. Of the songs that fit, the one with the same length and version, such as `Radio Edit`, comes first

An album is looked up by its artist and name first, and its songs only on that album.

---

## Usage

On a playlist's page, click **View missing songs**. Then:

1. **Load Tidal links** looks up each song on Tidal. The songs that Tidal does not have say so
2. **Tidal** next to a song opens it on Tidal
3. **Download Tidal links** saves the links that were found as a text file

---

## Missing Tracks Files

The synchronization process generates:

| File | Contents |
|------|----------|
| `missing_tracks_spotify.txt` | Spotify links for missing tracks |
| `missing_tracks_tidal.txt` | Tidal links for missing tracks |
| `missing_albums_tidal.txt` | Tidal links for missing albums |

These files are saved in your storage folder (`/app/config`).

---

## Tidal Downloader (Companion Project)

To automatically download missing tracks from Tidal, you can use the companion project:

**[spotify-to-plex-tidal-downloader](https://github.com/jjdenhertog/spotify-to-plex-tidal-downloader)**

This Docker container:
- Reads `missing_tracks_tidal.txt` and `missing_albums_tidal.txt` from your config folder
- Automatically downloads tracks using [Tiddl](https://github.com/oskvr37/tiddl)
- Runs on a configurable schedule (default: daily at 15:00)

### Quick Setup

```yaml
services:
    spotify-to-plex-tidal-downloader:
        container_name: spotify-to-plex-tidal-downloader
        restart: unless-stopped
        volumes:
            - '/path/to/playlists-to-plex/config:/app/config'
            - '/path/to/music/library:/app/download'
            - '/path/to/tiddl-config:/root/.tiddl'
        environment:
            - TZ=UTC
            - CRON_SCHEDULE=0 15 * * *
        image: 'jjdenhertog/spotify-to-plex-tidal-downloader:latest'
```

{: .important }
Bind `/app/config` to the **same volume** as Playlists to Plex for seamless integration.

{: .warning }
**Disclaimer**: Requires a Tidal HiFi subscription. For private use only. See the [full disclaimer](https://github.com/jjdenhertog/spotify-to-plex-tidal-downloader#disclaimer).
