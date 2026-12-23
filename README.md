<p align="center"><img src="docs/assets/images/logo.png" width="90"></p>
<h1 align="center">Spotify to Plex</h1>

<p align="center">
  <a href="https://hub.docker.com/r/jjdenhertog/spotify-to-plex"><img src="https://img.shields.io/docker/pulls/jjdenhertog/spotify-to-plex?style=flat-square&logo=docker" alt="Docker Pulls"></a>
  <a href="https://github.com/jjdenhertog/spotify-to-plex/stargazers"><img src="https://img.shields.io/github/stars/jjdenhertog/spotify-to-plex?style=flat-square&logo=github" alt="GitHub Stars"></a>
  <a href="https://github.com/jjdenhertog/spotify-to-plex/blob/main/LICENSE"><img src="https://img.shields.io/github/license/jjdenhertog/spotify-to-plex?style=flat-square" alt="License"></a>
  <a href="https://github.com/jjdenhertog/spotify-to-plex/issues"><img src="https://img.shields.io/github/issues/jjdenhertog/spotify-to-plex?style=flat-square" alt="Issues"></a>
</p>

<p align="center">
  A web application to sync your Spotify playlists with <a href="https://plex.tv/">Plex</a>. Automatically match songs, download missing tracks, and keep your music library in perfect sync.
</p>

<p align="center">
  <img src="docs/assets/images/app_overview.jpg" alt="Spotify to Plex Overview">
</p>

---

## Features

- Sync any Spotify playlist with Plex (including Spotify-owned playlists)
- Sync public [ListenBrainz](https://listenbrainz.org/) and [Apple Music](https://music.apple.com/) playlists too, with no Spotify credentials
- Advanced track matching with multiple search strategies
- Download missing tracks via Lidarr or SLSKD, or export them as Tidal links for the [companion Tidal downloader](https://chodeus.github.io/spotify-to-plex/integrations/tidal)
- Multiple Spotify user support
- Scheduled automatic synchronization
- Smart caching for faster syncs
---

> [!IMPORTANT]
> The Spotify account you create your Spotify app with needs an active **Premium** subscription. This is a [limitation Spotify added in 2026](https://developer.spotify.com/blog/2026-02-06-update-on-developer-access-and-platform-security), together with a limit of one app per account and a maximum of 5 connected users. See the [Spotify setup](https://chodeus.github.io/spotify-to-plex/spotify/app-setup) docs.

---

> [!TIP]
> The [recommended matching configuration](#recommended-matching-configuration) is what actually improves match quality. Every build ships upstream's defaults, this one included, so nothing changes until you apply it.

## Quick Start

```sh
docker run -d \
    -e SPOTIFY_API_CLIENT_ID=YOUR_CLIENT_ID \
    -e SPOTIFY_API_CLIENT_SECRET=YOUR_CLIENT_SECRET \
    -e SPOTIFY_API_REDIRECT_URI=https://chodeus.github.io/spotify-to-plex/callback.html \
    -e ENCRYPTION_KEY=YOUR_ENCRYPTION_KEY \
    -v /your/config/path:/app/config:rw \
    --network=host \
    ghcr.io/chodeus/spotify-to-plex:latest
```

Access the web interface at `http://[your-ip]:9030`. This runs this fork's image; see [Running it](#running-it) for its tags and `PLEX_APP_ID`.

The redirect URI is this fork's sign-in page. It shows what Spotify sends back as plain text, and it asks before passing the code to an address outside your network. If you set up with `https://jjdenhertog.github.io/spotify-to-plex/callback.html`, change the redirect URI in your Spotify app and in `SPOTIFY_API_REDIRECT_URI` to the one above: Spotify only accepts an exact match.

---

## About this fork

This fork is [jjdenhertog/spotify-to-plex](https://github.com/jjdenhertog/spotify-to-plex) `main` (v1.0.111) plus fixes that are not upstream. It publishes a stable image, `:latest`, and a `:nightly` one: see [Running it](#running-it). Switching to the upstream image drops the fixes below, but your configuration carries over.

### What it adds

**Matching**

- A track the title search cannot place is matched by its ISRC. MusicBrainz lists the track id of every release the recording is on, and Plex shows that id on files carrying MusicBrainz tags, as Lidarr writes them. This finds "JCB" when your library calls it "JCB Song". A track is taken only when exactly one candidate carries a listed id.
- Version checks compare the original title, ignore credits and track numbers, treat a bare "version" as noise, apply in every search backend, and judge a candidate on the wanted track's credits. Cached links are re-checked against the version filter as well as duration.
- A missing track can be matched to a Plex track by hand from the missing-tracks list. Playlist and album syncs then use that track, and it leaves this app's own missing-track lists at once. Its Lidarr album entry goes only when no other listed track still needs it; Lidarr and slskd themselves are never touched.

**Plex Home users**

- A Spotify user can be given a Plex Home user (user settings, Plex user). Playlists for items added from that user's library or recently played are then made in that Home user's Plex account, by the sync and by the page's Create and Update. Users with a PIN can't be picked.
- Home Assistant (MQTT) leaves those playlists out, since it plays as the Plex owner who can't see them, and the page hides their Plex Web link for the same reason.

**Lidarr and MusicBrainz**

- An album Lidarr already holds in full is not searched again because one of its tracks is missing from Plex. That search only re-downloaded the same album as an "upgrade", every night.
- MusicBrainz requests are paced from one place and identify the app, and the name search for albums without a Spotify link works.
- Albums missing from MusicBrainz are listed with Harmony links to import them, and a new artist stays monitored along with every album a run sends for it.

**slskd and Tidal**

- slskd: each file's length reaches the match filter, so its duration rows apply; among copies of one recording the peer likely to deliver soonest is tried first, and the search timeout is honoured.
- Tidal: the access token is kept only for the seconds Tidal grants it.

**Spotify**

- Playlists are read from Spotify's tracks endpoint before the scraper, and every page is mapped the same way. A playlist that comes back short is not synced, so a bad read cannot empty a Plex playlist.
- Albums with more than 50 tracks load every track, and a Spotify token is refreshed five minutes before it expires.

**ListenBrainz**

- A public ListenBrainz playlist is added by its link and needs no Spotify credentials. It is matched and synced like a Spotify playlist, and a missing album goes to Lidarr by its MusicBrainz release when ListenBrainz gives one.
- Cards and track rows show which source an item comes from.

**Apple Music**

- A public Apple Music playlist is added by its link and needs no Apple account and no Spotify credentials: its tracks are read from the playlist's public page. That page lists only the first tracks of a long playlist (300 at present), and a longer playlist is refused instead of synced short.
- A missing album is looked up in MusicBrainz by its Apple Music and iTunes Store addresses, then by its names, then under the artist Apple names for the album itself, before it goes to Lidarr. A match under Various Artists is not taken there: a compilation's title alone does not say which one it is. An album that is not found gets a Harmony link to its Apple Music album.

**Sync, web and container**

- Saved items are appended instead of rewritten from a stale copy, the recently-played switch is honoured, and having nothing enrolled is a quiet no-op that clears the missing-track files.
- MQTT is skipped when no broker is configured, `TZ` reaches the scheduler, and the web app no longer sends `Access-Control-Allow-Origin: *` on every path.
- One of each sync runs at a time, a job that ends early or fails still settles its status, and MQTT keeps Home Assistant's entities when Plex fails to answer.
- "Sync All" goes on to the other syncs on an install with no connected Spotify user, instead of stopping at the users step.
- Node 26, Next.js 16, React 19 and MUI 9, and current pins for the scraper's Python packages.

### What landed upstream

Earlier fork work that is upstream now, merged or reimplemented by the maintainer:

| | |
|---|---|
| [#128](https://github.com/jjdenhertog/spotify-to-plex/pull/128), [#135](https://github.com/jjdenhertog/spotify-to-plex/pull/135) → [#138](https://github.com/jjdenhertog/spotify-to-plex/pull/138) | `duration` and `version` as match filter fields — an 8:42 album cut can't be accepted for a 3:03 single, and duration alone can't separate two remixes of equal length |
| [#130](https://github.com/jjdenhertog/spotify-to-plex/pull/130), [#134](https://github.com/jjdenhertog/spotify-to-plex/pull/134), [@bfayers](https://github.com/bfayers)' [#113](https://github.com/jjdenhertog/spotify-to-plex/pull/113) | cached links are re-checked against duration so a wrong match stops being permanent, and you can match a track by hand |
| [#129](https://github.com/jjdenhertog/spotify-to-plex/pull/129) | expands album search hits into their tracks; Plex's track index can miss tracks whose album it has indexed |
| [#131](https://github.com/jjdenhertog/spotify-to-plex/pull/131) | falls back to single-track lookups when Spotify's batch endpoint returns 403 for development-mode apps |
| [#132](https://github.com/jjdenhertog/spotify-to-plex/pull/132) | raises the API body limit so multi-thousand-track playlists stop returning HTTP 413 |
| [#133](https://github.com/jjdenhertog/spotify-to-plex/pull/133) | matches cache writes by Spotify id instead of title/artist equality |
| [#136](https://github.com/jjdenhertog/spotify-to-plex/pull/136) | search a playlist, and review tracks that matched more than one candidate |
| [#139](https://github.com/jjdenhertog/spotify-to-plex/pull/139) | lets the new fields through match filter validation, so the configuration below can be saved |
| [#140](https://github.com/jjdenhertog/spotify-to-plex/pull/140) | wires `slskd-music-search` into the build graph |

### Running it

The [Quick Start](#quick-start) command runs `ghcr.io/chodeus/spotify-to-plex:latest`. Choose between two tags, both upstream `main` with the fixes above:

| Tag | Branch | What it is |
|---|---|---|
| `:latest` | `main` | The stable line: it takes `nightly`'s changes in batches. |
| `:nightly` | `nightly` | Every merged change as soon as it lands, dependency updates included. It can break. |

Both tags get updates of the base image (a new major version reaches `nightly` first), and a daily check rebuilds a tag when its OS packages fall behind.

`:testing`, the tag this page named before, follows `:nightly` until the first numbered release and gets no updates after that. Move to `:latest` or `:nightly`.

The container starts as root and runs the app as `PUID`:`PGID` (default `99:100`, Unraid's nobody:users). On start it hands any config files owned by someone else to that user, and it refuses to start, with a message, if the config directory is not writable by it. Set `PUID`/`PGID` to change the owner. `PORT` moves the web UI (default `9030`).

`PLEX_APP_ID` is not required — the image already sets it, which is why it is absent from the Quick Start. It is the `X-Plex-Client-Identifier` this app presents to Plex, not a credential, and it is the same value for everyone running the image. Pass it explicitly only if you want your install to appear in Plex's authorised devices as its own client:

```sh
    -e PLEX_APP_ID=$(head -c 32 /dev/urandom | base64) \
```

Set it before your first login and keep it — changing it later invalidates the stored Plex token and you will have to sign in again.

Everything else — setup, Spotify app creation, Lidarr and slskd integration — is in the [documentation](https://chodeus.github.io/spotify-to-plex/).

---

## Recommended matching configuration

**This is the part that does the work.** The app makes two new matching signals *available*; this configuration is what switches them on. Without it you are running the same matching as before, with the new capabilities sitting unused.

The shipped defaults are untouched, so nothing about your matching changes until you choose it.

> [!WARNING]
> The filters below use the `duration` and `version` fields. They exist on upstream `main` and in this image, but **not in v1.0.107 or earlier**. On an older build an unknown field makes the whole rule fail to parse and match nothing — every row silently stops matching and your playlists come out empty. Switch the filters back before downgrading.

### Applying it

Go to **Settings → Music Search → Match Filters** and replace the eight rows with these. This is the exact set running on my own library — ~1,000 tracks across 9 playlists:

```json
[
  "artist:match AND title:match AND duration:similarity>=0.65 AND version:match",
  "artist:contains AND title:match AND duration:similarity>=0.65 AND version:match",
  "artist:similarity>=0.85 AND title:similarity>=0.85 AND duration:similarity>=0.65 AND version:match",
  "artist:match AND title:similarity>=0.8 AND duration:similarity>=0.65 AND version:match",
  "artist:match AND title:contains AND duration:similarity>=0.65 AND version:match",
  "artistWithTitle:similarity>=0.9 AND duration:similarity>=0.65 AND version:match",
  "artist:contains AND title:contains AND album:contains AND duration:similarity>=0.65 AND version:match",
  "artist:similarity>=0.7 AND album:match AND title:similarity>=0.85 AND duration:similarity>=0.65 AND version:match"
]
```

### Why these rows

Three things are going on:

**`duration:similarity>=0.65` on every row.** An exact copy scores 0.99+, radio-vs-album variance lands around 0.8–0.9, and radio-vs-extended or an outright wrong recording falls below 0.65. It catches gross mismatches, not subtle ones.

**`version:match` on every row.** Duration cannot tell two remixes apart when they are the same length. This compares what the titles claim, ignoring featured-artist credits, years and the words in your Text Processing noise list — so `(Original Mix)` and `(feat. X)` are not treated as differences, but `(Jauz remix)` and `- UK Edit` are.

**Row order matters.** Filters are evaluated top-down and the first row returning anything sets the match, so the order decides which *imperfect* match is preferred. The one exception: a later row that finds the exact edit you asked for (same artist, title and version, length within 3%) replaces an earlier imperfect match, so a radio edit that only a `title:contains` row can see still beats the album cut an exact-title row found first. `artist:match AND title:contains` is demoted below the exact-title rows here, because otherwise a search for "Perfect (Exceeder)" happily settles for a track called "Exceeder".

The trade is deliberate: a wrong match is silent and permanent, a missing track flows to Lidarr or slskd and fixes itself once the file arrives. This configuration prefers the miss. Expect playlists to be a little smaller and to fill back in as downloads land. A track that is already in your library under a different title is usually found by the ISRC match instead of waiting on a download.

Text Processing and Search Approaches are left at their defaults.

---

## Documentation

For detailed setup instructions, configuration options, and integration guides:

**[Read the full documentation](https://chodeus.github.io/spotify-to-plex/)**

---

## Support This Open-Source Project

If you appreciate my work, consider starring this repository or making a donation to support ongoing development. Your support means the world to me—thank you!

[![Buy Me a Coffee](https://www.buymeacoffee.com/assets/img/custom_images/orange_img.png)](https://www.buymeacoffee.com/jjdenhertog)

Are you a developer with some free time on your hands? It would be great if you can help me maintain and improve this project.

---

## License

This project is open source and available under the [MIT License](LICENSE).
