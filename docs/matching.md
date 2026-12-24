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

## Recommended Matching Configuration

**This is the part that does the work.** The app can also compare a song's length and version. The shipped defaults do not use either, so nothing about your matching changes until you apply this configuration.

{: .warning }
The filters below use the `duration` and `version` fields. The original project has them too, but **not in v1.0.107 or earlier**. On an older build an unknown field makes the whole rule fail to parse and match nothing — every row silently stops matching and your playlists come out empty. Switch the filters back before downgrading.

### Applying it

Go to **Settings → Matching settings → Match Filters** and replace the eight rows with these. This is the exact set running on my own library — ~1,000 tracks across 9 playlists:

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

The trade is deliberate: a wrong match is silent and permanent, while a missing track can go to Lidarr or slskd and is matched once the file arrives. That happens on its own only when the integration and its automatic sync are both turned on; both are off at first. This configuration prefers the miss. Expect playlists to be a little smaller, and to fill back in as downloads land. A track that is already in your library under a different title is usually found by the ISRC match instead of waiting on a download.

Text Processing and Search Approaches are left at their defaults.

---

## Analyzing Unmatched Tracks

When a song is not getting matched, you can analyze the track under **Settings → Matching settings → Test Configuration**.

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
