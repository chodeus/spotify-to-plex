---
title: Installation
nav_order: 2
---

# Installation

Install the Playlists to Plex app using a Docker container. Once up and running you will find the instance at `http://[ipaddress]:9030`. You can change the port number by setting the `PORT` environment variable.

---

## Prerequisites

Before you begin, you'll need:

### 1. Encryption Key (required for Spotify user integration)

```bash
openssl rand -hex 32
```

### 2. Spotify API Credentials (not needed for ListenBrainz or Apple Music playlists)

Get them from the [Spotify Developer site](https://developer.spotify.com/). See the [Spotify App Configuration](spotify/app-setup) guide for detailed instructions.

### 3. Tidal API Credentials (optional)

For matching missing songs with Tidal:
- Register at the [Tidal Developer Portal](https://developer.tidal.com/)
- [Set your country](integrations/tidal#your-country) too: Tidal does not have the same songs in every one
- Only client credentials (Client ID and Secret) are needed - no OAuth flow required

### 4. Lidarr API Key (optional)

For automatic album downloads:
- Find it in Lidarr under Settings → General → Security → API Key

### 5. SLSKD API Key (optional)

For P2P downloads from Soulseek:
- Generate using: `openssl rand -base64 48`
- Configure in your SLSKD instance's `slskd.yml` file

---

## Docker Installation

```sh
docker run -d \
    -e PORT=9030 \
    -e SPOTIFY_API_CLIENT_ID=YOUR_CLIENT_ID \
    -e SPOTIFY_API_CLIENT_SECRET=YOUR_CLIENT_SECRET \
    -e SPOTIFY_API_REDIRECT_URI=https://chodeus.github.io/playlists-to-plex/callback.html \
    -e ENCRYPTION_KEY=YOUR_ENCRYPTION_KEY \
    -e PLEX_APP_ID=eXf+f9ktw3CZ8i45OY468WxriOCtoFxuNPzVeDcAwfw= \
    -v /local/directory/:/app/config:rw \
    --name=playlists-to-plex \
    --network=host \
    --restart on-failure:4 \
    ghcr.io/chodeus/playlists-to-plex:latest
```

{: .note }
All data is stored in `/app/config` - make sure to mount this as a volume for persistent storage.

### Image tags

- `:latest` is the stable line.
- `:nightly` has every merged change as soon as it lands, and can break.
- `:testing`, which this page named before, is at the old image address only. It follows `:nightly` until the first numbered release and gets no updates after that. Move to one of the two above.

### Moving from the old name

This app was called Spotify to Plex, and its image was `ghcr.io/chodeus/spotify-to-plex`. That address still gets every new `:latest` and `:nightly`, so your container keeps updating.

To move, change the image address of your container to `ghcr.io/chodeus/playlists-to-plex`, with the tag `:latest` or `:nightly`. Keep the config folder and the redirect URI as they are: the old sign-in address still works.

### Optional Environment Variables

```sh
    -e TZ=Europe/Amsterdam \
    -e PUID=99 \
    -e PGID=100 \
    -e UMASK=002 \
    -e TIDAL_API_CLIENT_ID=YOUR_TIDAL_CLIENT_ID \
    -e TIDAL_API_CLIENT_SECRET=YOUR_TIDAL_CLIENT_SECRET \
    -e TIDAL_API_COUNTRY_CODE=YOUR_TWO_LETTER_COUNTRY_CODE \
    -e LIDARR_API_KEY=YOUR_LIDARR_API_KEY \
    -e SLSKD_API_KEY=YOUR_SLSKD_API_KEY \
```

`TZ` is the timezone of the sync times. Without it they are in UTC.

The container starts as root and runs the app as `PUID`:`PGID` (default `99:100`, Unraid's nobody:users). On start it hands config files owned by someone else to that user, and it stops with a message when that user cannot write to the config directory. `UMASK` (default `002`) sets the permissions of the files the app writes.

The `MQTT_*` settings are on the [MQTT / Home Assistant](integrations/mqtt) page.

`PLEX_APP_ID` is how this app names itself to Plex. The image sets it, and it is not a secret. Use a value of your own only to see your install as its own entry in Plex's authorised devices, and set it before your first login: changing it later signs you out of Plex.

---

## Portainer Installation

Create a new stack with the following configuration:

```yaml
services:
    playlists-to-plex:
        container_name: playlists-to-plex
        restart: unless-stopped
        volumes:
            - '/local/directory:/app/config'
        environment:
            - PORT=9030
            - SPOTIFY_API_CLIENT_ID=YOUR_CLIENT_ID
            - SPOTIFY_API_CLIENT_SECRET=YOUR_CLIENT_SECRET
            - SPOTIFY_API_REDIRECT_URI=https://chodeus.github.io/playlists-to-plex/callback.html
            - ENCRYPTION_KEY=YOUR_ENCRYPTION_KEY
            - PLEX_APP_ID=eXf+f9ktw3CZ8i45OY468WxriOCtoFxuNPzVeDcAwfw=
        network_mode: "host"
        image: 'ghcr.io/chodeus/playlists-to-plex:latest'
```

Add optional integrations as needed:

```yaml
            - TIDAL_API_CLIENT_ID=YOUR_TIDAL_CLIENT_ID
            - TIDAL_API_CLIENT_SECRET=YOUR_TIDAL_CLIENT_SECRET
            - TIDAL_API_COUNTRY_CODE=YOUR_TWO_LETTER_COUNTRY_CODE
            - LIDARR_API_KEY=YOUR_LIDARR_API_KEY
            - SLSKD_API_KEY=YOUR_SLSKD_API_KEY
```

---

## Unraid Installation

Install from the Community Applications (CA) store by searching for "spotify-to-plex". The template there is the original project's: set **Repository** to `ghcr.io/chodeus/playlists-to-plex:latest` before you apply it.

{: .important }
The Unraid template from CA does **not** include the Lidarr and SLSKD environment variables by default. You must add these manually if you want to use those integrations.

### Adding Environment Variables in Unraid

1. Go to the Docker tab in Unraid
2. Click on the `spotify-to-plex` container
3. Select **Edit**
4. Click **+ Add another Path, Port, Variable, Label or Device**
5. Configure as follows:
   - **Config Type:** Variable
   - **Name:** SLSKD API Key (or any descriptive name)
   - **Key:** `SLSKD_API_KEY`
   - **Value:** Your generated API key
6. Repeat for `LIDARR_API_KEY` if needed
7. Click **Apply**

See the [Lidarr Integration](integrations/lidarr) and [SLSKD Integration](integrations/slskd) pages for details on generating API keys and configuring these integrations.
