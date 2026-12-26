<p align="center"><img src="docs/assets/images/logo.png" width="110" alt=""></p>
<h1 align="center">Playlists to Plex</h1>

<p align="center">
  Sync your Spotify, ListenBrainz and Apple Music playlists with <a href="https://plex.tv/">Plex</a>: match the songs you have, and fetch the ones you are missing.
</p>

<p align="center">
  <a href="https://chodeus.github.io/playlists-to-plex/"><img src="https://img.shields.io/badge/docs-read-e5a00d?style=flat-square" alt="Documentation"></a>
  <a href="https://github.com/chodeus/playlists-to-plex/pkgs/container/playlists-to-plex"><img src="https://img.shields.io/badge/image-ghcr.io-2496ed?style=flat-square&logo=docker&logoColor=white" alt="Docker image"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/chodeus/playlists-to-plex?style=flat-square" alt="License"></a>
</p>

<p align="center">
  <img src="docs/assets/images/app_overview.jpg" alt="Playlists to Plex overview">
</p>

This app was called Spotify to Plex. The old image address, `ghcr.io/chodeus/spotify-to-plex`, still gets every new `:latest` and `:nightly`, and the old sign-in address still works. [How to move](https://chodeus.github.io/playlists-to-plex/installation#moving-from-the-old-name).

## Features

- **Spotify**: any playlist, including Spotify's own, plus albums, liked songs and what you played lately, for several users
- **ListenBrainz and Apple Music**: public playlists by their link, with no account and no credentials
- **Matching you can tune**: several search strategies, ISRC matching, length and version checks, and matching by hand
- **Missing songs**: sent to [Lidarr](https://chodeus.github.io/playlists-to-plex/integrations/lidarr) or [slskd](https://chodeus.github.io/playlists-to-plex/integrations/slskd), or listed as [Tidal](https://chodeus.github.io/playlists-to-plex/integrations/tidal) links
- **Automatic sync** on a schedule, as a Plex playlist or collection
- **Plex Home users** and **Home Assistant** ([MQTT](https://chodeus.github.io/playlists-to-plex/integrations/mqtt))

## Quick start

```sh
docker run -d \
    -e SPOTIFY_API_CLIENT_ID=YOUR_CLIENT_ID \
    -e SPOTIFY_API_CLIENT_SECRET=YOUR_CLIENT_SECRET \
    -e SPOTIFY_API_REDIRECT_URI=https://chodeus.github.io/playlists-to-plex/callback.html \
    -e ENCRYPTION_KEY=YOUR_ENCRYPTION_KEY \
    -v /your/config/path:/app/config:rw \
    --network=host \
    ghcr.io/chodeus/playlists-to-plex:latest
```

Open `http://[your-ip]:9030`. Compose, Unraid and the other settings are in the [installation guide](https://chodeus.github.io/playlists-to-plex/installation).

> [!IMPORTANT]
> The Spotify account that owns your Spotify app needs an active **Premium** subscription. Spotify [added this in 2026](https://developer.spotify.com/blog/2026-02-06-update-on-developer-access-and-platform-security), with a limit of one app per account and 5 connected users. ListenBrainz and Apple Music playlists need none of the Spotify settings.

> [!TIP]
> If Lidarr or slskd downloads your missing songs, click **Use Strict** under **Settings → Matching**. It also compares each song's length and version. [What it does](https://chodeus.github.io/playlists-to-plex/matching#standard-or-strict).

| Tag | What it is |
|---|---|
| `:latest` | The stable line. |
| `:nightly` | Every merged change as soon as it lands. It can break. |
| `:testing` | The old name of `:nightly`, at the old image address only. It stops at the first numbered release: move to one of the two above. |

## Known limits

- An Apple Music playlist's public page lists only its first tracks (300 at present). From a longer playlist, only those sync.
- A Spotify playlist that comes back short is not synced, so a bad read cannot empty a Plex playlist.

## Coming from the original project

This is a fork of [jjdenhertog/spotify-to-plex](https://github.com/jjdenhertog/spotify-to-plex), at its v1.0.111 plus the work done here. Your configuration carries over. If you go back, the original does not know ListenBrainz or Apple Music items.

Change the redirect URI to the one above, in your Spotify app and in `SPOTIFY_API_REDIRECT_URI`: Spotify only accepts an exact match.

## Credits and license

Built on [spotify-to-plex](https://github.com/jjdenhertog/spotify-to-plex) by [Jaap den Hertog](https://github.com/jjdenhertog) and its contributors. Spotify's own playlists are read with [SpotifyScraper](https://github.com/AliAkhtari78/SpotifyScraper).

Licensed under the [GNU Affero General Public License 3.0](LICENSE). The parts that come from the original, and earlier contributions by others, stay under the [Apache License 2.0](licenses/Apache-2.0.txt). [NOTICE](NOTICE) says which parts those are, what this version is based on and where its changes are recorded. New contributions come in under the AGPL-3.0.

Not affiliated with or endorsed by Spotify, Apple, ListenBrainz, Plex or Tidal. Their names and logos belong to their owners.
