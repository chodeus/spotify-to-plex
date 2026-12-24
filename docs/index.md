---
title: Home
layout: home
nav_order: 1
---

# Playlists to Plex

A web application to sync your Spotify, ListenBrainz and Apple Music playlists with [Plex](https://plex.tv/). Automatically match songs, download missing tracks, and keep your music library in perfect sync.

![Playlists to Plex Overview](assets/images/app_overview.jpg)

---

## Key Features

### Comprehensive Spotify Sync
Synchronize **any** Spotify playlist with Plex, including:
- Spotify-owned playlists (Spotify Song mixes)
- Liked songs and albums
- Personal, private, and collaborative playlists
- Daylist, and the playlists and albums you played lately

### ListenBrainz and Apple Music
Add a public playlist by its link, with no account and no credentials.

### Extensive Track Matching
Advanced matching algorithms that find your songs across different formats:
- Multiple search strategies with customizable approaches
- Fuzzy matching for remixes, live versions, and alternative recordings
- Real-time match quality indicators

### Automatic Missing Track Downloads
Never miss a song from your playlists:
- [Lidarr](https://github.com/Lidarr/Lidarr) integration for complete albums
- [SLSKD](https://github.com/slskd/slskd) integration for P2P downloads
- [Tidal](https://tidal.com/) matching for finding alternatives

### Smart Synchronization
Set it and forget it with automatic playlist syncing:
- Scheduled synchronization with customizable intervals
- Multiple Spotify user support
- Smart caching for faster subsequent syncs

---

## Getting Started

1. [Install](installation) the application using Docker
2. Follow the [Quick Start](quick-start) guide
3. [Configure Spotify](spotify/) authentication


---

## Why Playlists to Plex?

Jaap den Hertog started [this project](https://github.com/jjdenhertog/spotify-to-plex) to keep the songs from Spotify in step with a Plex, Sonos and Home Assistant setup. This version adds more playlist sources and stricter matching.

**What makes this different:**
- Web interface with detailed match information
- Works with Spotify-owned playlists that other tools can't access
- Multiple download integrations (Lidarr, SLSKD), plus Tidal link lists for the [companion Tidal downloader](integrations/tidal)
- Multiple Spotify user support
- Complete transparency in how songs are matched
