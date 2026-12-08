---
title: Track Matching
nav_order: 5
---

# Track Matching

This app tries to match songs as best as possible using different approaches. When a song can't be matched even though you have it, it's best to raise an issue so we can dive into it.

---

## How Matching Works

The app uses multiple search strategies to find your songs in Plex:

- Artist and track name matching
- Album cross-referencing
- Fuzzy matching for variations (remixes, live versions)
- Multiple search approaches with customizable settings

When a song is found but isn't a perfect match, you will see a warning indicator.

---

## Analyzing Unmatched Tracks

When a song is not getting matched, you can analyze the track in the Music Search Configuration (in the Advanced tab).

![Track Analyzer](assets/images/track_analyzer.jpg)

This shows you exactly what is going on and helps identify why a track couldn't be found.

---

## Missing Songs

You can view all songs that cannot be matched and:

- Download as a text file containing all song links
- Match them with Tidal (requires [Tidal credentials](installation#3-tidal-api-credentials-optional))
- Send missing albums to [Lidarr](integrations/lidarr) for automatic download
- Search via [SLSKD](integrations/slskd) for P2P downloads
- Match one by hand with **Match in Plex**, which searches your library for it

### Matching by hand

A song you pick with **Match in Plex** is used by every sync from then on, for playlists and for albums, and it leaves the missing lists at once. Its Lidarr album request is dropped only when no other missing song still needs that album. Lidarr and SLSKD themselves are not touched, so anything already downloading or seeding stays as it is.

---

## Spotify API Limitations

Due to changes to Spotify's Web API (November 2024), many public Spotify-owned playlists can no longer be accessed through the official API. To work around these limitations, this project leverages [SpotifyScraper](https://github.com/AliAkhtari78/SpotifyScraper) for extracting playlist data.

### Limitations

| Limitation | Details |
|------------|---------|
| Rate limiting | Large numbers of requests may be throttled |

Full playlists are fetched through SpotifyScraper (`max_tracks: null`), and through the official API with pagination for user playlists and manual imports (`/import/[id]` with `?full=1`).

---

## Performance & Caching

Most API requests to Plex and Tidal take time, so data is cached extensively.

### How Caching Works

- Each load checks a saved match against Plex first. A match Plex no longer has is dropped, as is an automatic match whose length does not fit the song or a title match of another version (a remix for the original)
- On a playlist, a saved match that passes is reused, and a song left with no match is searched again. A match not made by hand is also searched again by the first sync, or playlist load without fast search, after it turns a week old
- An album is searched again on every load and sync: a saved hand pick or ISRC match that passes takes the place of the search's match, and other saved matches are not used
- When reloading an existing playlist, songs with no saved match are searched, and so are saved matches due their weekly search (above)
- Requests are made in sets of 5 tracks at a time
- You can interrupt the process - matched songs are saved immediately

### Removing Cache

All cached data is stored in `track_links.json` in the storage folder.

**Options:**
1. Delete `track_links.json` to remove all cached matches
2. Click the refresh icon on the playlist screen to search again for every song not matched by hand. A saved match that passes the check against Plex (above) stays when the new search finds nothing, and an ISRC match (the exact recording) stays unless another ISRC match replaces it

![Clear Cache](assets/images/clear_cache.jpg)

### Large Playlists

For extremely large playlists (200+ songs), you're prompted to use the `fast` search option. This scans your library using only the first search approach for better performance. A fast load leaves saved matches due their weekly search to the next sync, so a one-approach search cannot replace them. Refresh on a fast page still searches every song not matched by hand, with that one approach, and a match it finds replaces a saved one as described under Removing Cache.

{: .note }
Any matched songs are cached, so there is little harm to interrupting the process. The next sync reuses them.
